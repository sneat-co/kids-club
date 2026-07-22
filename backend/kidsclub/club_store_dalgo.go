package kidsclub

import (
	"context"
	"fmt"
	"time"

	"github.com/dal-go/dalgo/dal"
	"github.com/dal-go/record"
)

// Sneat space-module key convention (mirrors
// sneat-core-modules/spaceus/dbo4spaceus): an item of a space module lives at
//
//	spaces/{spaceID} -> ext/{moduleID} -> {collection}/{itemID}
//
// For kidsclub that is spaces/{spaceID}/ext/kidsclub/clubs/{clubID}.
//
// A club is also mirrored into a top-level publicClubsCollection record keyed
// by clubID alone, so the public club page (no space context) can resolve it
// without knowing which space owns the club.
const (
	spacesCollection      = "spaces"
	extCollection         = "ext"
	moduleID              = "kidsclub"
	clubsCollection       = "clubs"
	publicClubsCollection = "kidsClubs" // top-level clubID → club lookup
)

// clubDBO is the persisted representation of a Club. SpaceID is denormalised
// onto the record (even though it's part of the space-scoped key's path) so
// the top-level public lookup record — which has no space-scoped key — still
// carries it, and so the in-memory adapter (which keys collections by name
// only) stays consistent with the space-scoped record — same rationale as
// eventius's eventDBO.
// firestore tags (NOT json): see the matching comment on registrationDBO in
// registration_store_dalgo.go — the Firestore client only honours
// "firestore:" struct tags, not "json:". Club reads are all direct key
// lookups today (no WhereField queries), so this repo didn't hit the bug
// here, but keeping the wire shape consistent (lowerCamelCase) avoids the
// same trap if a query is ever added.
type clubDBO struct {
	SpaceID        string    `json:"spaceID" firestore:"spaceID"`
	Title          string    `json:"title" firestore:"title"`
	Venue          string    `json:"venue" firestore:"venue"`
	ConsentVersion string    `json:"consentVersion" firestore:"consentVersion"`
	ConsentText    string    `json:"consentText" firestore:"consentText"`
	CreatedBy      string    `json:"createdBy" firestore:"createdBy"`
	CreatedAt      time.Time `json:"createdAt" firestore:"createdAt"`
}

func toDBO(c Club) clubDBO {
	return clubDBO{
		SpaceID:        c.SpaceID,
		Title:          c.Title,
		Venue:          c.Venue,
		ConsentVersion: c.ConsentVersion,
		ConsentText:    c.ConsentText,
		CreatedBy:      c.CreatedBy,
		CreatedAt:      c.CreatedAt,
	}
}

func (d clubDBO) toClub(clubID string) Club {
	return Club{
		ID:             clubID,
		SpaceID:        d.SpaceID,
		Title:          d.Title,
		Venue:          d.Venue,
		ConsentVersion: d.ConsentVersion,
		ConsentText:    d.ConsentText,
		CreatedBy:      d.CreatedBy,
		CreatedAt:      d.CreatedAt,
	}
}

// clubKey builds the dalgo key for a club at
// /spaces/{spaceID}/ext/kidsclub/clubs/{clubID}.
func clubKey(spaceID, clubID string) *record.Key {
	spaceKey := record.NewKeyWithID(spacesCollection, spaceID)
	moduleKey := record.NewKeyWithParentAndID(spaceKey, extCollection, moduleID)
	return record.NewKeyWithParentAndID(moduleKey, clubsCollection, clubID)
}

// publicClubKey builds the dalgo key for the top-level public lookup record
// at /kidsClubs/{clubID}.
func publicClubKey(clubID string) *record.Key {
	return record.NewKeyWithID(publicClubsCollection, clubID)
}

// dalgoClubStore is a ClubStore backed by a dalgo dal.DB. Tests use dalgo's
// in-memory database (dalgo2memory); production wires a Firestore DB.
type dalgoClubStore struct {
	db dal.DB
}

// NewDalgoClubStore returns a ClubStore backed by the given dalgo database.
func NewDalgoClubStore(db dal.DB) ClubStore {
	return &dalgoClubStore{db: db}
}

// Create writes the space-scoped club record and the top-level public lookup
// record in one transaction, so the two can never observably diverge.
func (s *dalgoClubStore) Create(ctx context.Context, c Club) error {
	dbo := toDBO(c)
	return s.db.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error {
		// SetError(nil) marks the record as "retrieved" (dalgo's Record.Data()
		// panics otherwise: dalgo2firestore's tx.Set() reads record.Data(), which
		// requires a record that was either Get()-populated or explicitly
		// cleared via SetError(nil) — NewRecordWithData() alone isn't enough
		// despite what its doc comment suggests). Only the in-memory adapter
		// (used by the unit tests) tolerates the raw record, which is why this
		// only surfaced against the real Firestore adapter (the e2e's job).
		if err := tx.Set(ctx, record.NewRecordWithData(clubKey(c.SpaceID, c.ID), &dbo).SetError(nil)); err != nil {
			return fmt.Errorf("failed to persist club: %w", err)
		}
		public := dbo
		if err := tx.Set(ctx, record.NewRecordWithData(publicClubKey(c.ID), &public).SetError(nil)); err != nil {
			return fmt.Errorf("failed to persist public club lookup: %w", err)
		}
		return nil
	})
}

func (s *dalgoClubStore) Get(ctx context.Context, spaceID, clubID string) (Club, error) {
	var dbo clubDBO
	err := s.db.RunReadonlyTransaction(ctx, func(ctx context.Context, tx dal.ReadTransaction) error {
		rec := record.NewRecordWithData(clubKey(spaceID, clubID), &dbo)
		if err := tx.Get(ctx, rec); err != nil {
			if record.IsNotFound(err) {
				return ErrNotFound
			}
			return fmt.Errorf("failed to read club: %w", err)
		}
		if !rec.Exists() {
			return ErrNotFound
		}
		return nil
	})
	if err != nil {
		return Club{}, err
	}
	return dbo.toClub(clubID), nil
}

func (s *dalgoClubStore) ResolvePublic(ctx context.Context, clubID string) (Club, error) {
	var dbo clubDBO
	err := s.db.RunReadonlyTransaction(ctx, func(ctx context.Context, tx dal.ReadTransaction) error {
		rec := record.NewRecordWithData(publicClubKey(clubID), &dbo)
		if err := tx.Get(ctx, rec); err != nil {
			if record.IsNotFound(err) {
				return ErrNotFound
			}
			return fmt.Errorf("failed to read public club lookup: %w", err)
		}
		if !rec.Exists() {
			return ErrNotFound
		}
		return nil
	})
	if err != nil {
		return Club{}, err
	}
	return dbo.toClub(clubID), nil
}
