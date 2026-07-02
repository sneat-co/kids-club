package kidsclub

import (
	"context"
	"fmt"
	"time"

	"github.com/dal-go/dalgo/dal"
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
type clubDBO struct {
	SpaceID        string    `json:"spaceID"`
	Title          string    `json:"title"`
	Venue          string    `json:"venue"`
	ConsentVersion string    `json:"consentVersion"`
	ConsentText    string    `json:"consentText"`
	CreatedBy      string    `json:"createdBy"`
	CreatedAt      time.Time `json:"createdAt"`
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
func clubKey(spaceID, clubID string) *dal.Key {
	spaceKey := dal.NewKeyWithID(spacesCollection, spaceID)
	moduleKey := dal.NewKeyWithParentAndID(spaceKey, extCollection, moduleID)
	return dal.NewKeyWithParentAndID(moduleKey, clubsCollection, clubID)
}

// publicClubKey builds the dalgo key for the top-level public lookup record
// at /kidsClubs/{clubID}.
func publicClubKey(clubID string) *dal.Key {
	return dal.NewKeyWithID(publicClubsCollection, clubID)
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
		if err := tx.Set(ctx, dal.NewRecordWithData(clubKey(c.SpaceID, c.ID), &dbo)); err != nil {
			return fmt.Errorf("failed to persist club: %w", err)
		}
		public := dbo
		if err := tx.Set(ctx, dal.NewRecordWithData(publicClubKey(c.ID), &public)); err != nil {
			return fmt.Errorf("failed to persist public club lookup: %w", err)
		}
		return nil
	})
}

func (s *dalgoClubStore) Get(ctx context.Context, spaceID, clubID string) (Club, error) {
	var dbo clubDBO
	err := s.db.RunReadonlyTransaction(ctx, func(ctx context.Context, tx dal.ReadTransaction) error {
		rec := dal.NewRecordWithData(clubKey(spaceID, clubID), &dbo)
		if err := tx.Get(ctx, rec); err != nil {
			if dal.IsNotFound(err) {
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
		rec := dal.NewRecordWithData(publicClubKey(clubID), &dbo)
		if err := tx.Get(ctx, rec); err != nil {
			if dal.IsNotFound(err) {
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
