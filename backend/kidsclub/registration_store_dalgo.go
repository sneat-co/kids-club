package kidsclub

import (
	"context"
	"fmt"
	"reflect"
	"sort"
	"time"

	"github.com/dal-go/dalgo/dal"
	dto4kidsclub "github.com/sneat-co/kids-club-contract/backend/dto4kidsclub"
)

// registrationsCollection is the child collection of a club holding its
// registrations: /spaces/{spaceID}/ext/kidsclub/clubs/{clubID}/registrations.
const registrationsCollection = "registrations"

// registrationDBO is the persisted representation of a Registration. clubID
// and spaceID are denormalised onto the record so the roster query can
// filter by the owning club (Firestore scopes sub-collection queries by the
// parent path; the in-memory adapter keys collections by name only, so these
// fields keep the two backends consistent) — same rationale as eventius's
// invitationDBO.
type registrationDBO struct {
	ClubID                string                         `json:"clubID"`
	SpaceID               string                         `json:"spaceID"`
	ParentUID             string                         `json:"parentUID"`
	Children              []dto4kidsclub.Child           `json:"children"`
	EmergencyContactName  string                         `json:"emergencyContactName"`
	EmergencyContactPhone string                         `json:"emergencyContactPhone"`
	Pickups               []string                       `json:"pickups,omitempty"`
	Consent               dto4kidsclub.ConsentAcceptance `json:"consent"`
	CreatedAt             time.Time                      `json:"createdAt"`
}

func toRegistrationDBO(r Registration) registrationDBO {
	return registrationDBO{
		ClubID:                r.ClubID,
		SpaceID:               r.SpaceID,
		ParentUID:             r.ParentUID,
		Children:              r.Children,
		EmergencyContactName:  r.EmergencyContactName,
		EmergencyContactPhone: r.EmergencyContactPhone,
		Pickups:               r.Pickups,
		Consent:               r.Consent,
		CreatedAt:             r.CreatedAt,
	}
}

func (d registrationDBO) toRegistration(id string) Registration {
	return Registration{
		ID:                    id,
		ClubID:                d.ClubID,
		SpaceID:               d.SpaceID,
		ParentUID:             d.ParentUID,
		Children:              d.Children,
		EmergencyContactName:  d.EmergencyContactName,
		EmergencyContactPhone: d.EmergencyContactPhone,
		Pickups:               d.Pickups,
		Consent:               d.Consent,
		CreatedAt:             d.CreatedAt,
	}
}

// registrationsCollectionRef is the dalgo collection ref for a club's
// registrations, parented at /spaces/{spaceID}/ext/kidsclub/clubs/{clubID}.
func registrationsCollectionRef(spaceID, clubID string) dal.CollectionRef {
	return dal.NewCollectionRef(registrationsCollection, "", clubKey(spaceID, clubID))
}

// registrationKey builds the dalgo key for one registration at
// /spaces/{spaceID}/ext/kidsclub/clubs/{clubID}/registrations/{registrationID}.
func registrationKey(spaceID, clubID, registrationID string) *dal.Key {
	return dal.NewKeyWithParentAndID(clubKey(spaceID, clubID), registrationsCollection, registrationID)
}

// dalgoRegistrationStore is a RegistrationStore backed by a dalgo dal.DB.
// Tests use dalgo's in-memory database (dalgo2memory); production wires a
// Firestore DB.
type dalgoRegistrationStore struct {
	db dal.DB
}

// NewDalgoRegistrationStore returns a RegistrationStore backed by the given
// dalgo database.
func NewDalgoRegistrationStore(db dal.DB) RegistrationStore {
	return &dalgoRegistrationStore{db: db}
}

func (s *dalgoRegistrationStore) Create(ctx context.Context, r Registration) error {
	dbo := toRegistrationDBO(r)
	return s.db.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error {
		rec := dal.NewRecordWithData(registrationKey(r.SpaceID, r.ClubID, r.ID), &dbo)
		if err := tx.Set(ctx, rec); err != nil {
			return fmt.Errorf("failed to persist registration: %w", err)
		}
		return nil
	})
}

func (s *dalgoRegistrationStore) ListByClub(ctx context.Context, spaceID, clubID string) ([]Registration, error) {
	q := dal.From(registrationsCollectionRef(spaceID, clubID)).NewQuery().
		WhereField("clubID", dal.Equal, clubID).
		SelectIntoRecord(func() dal.Record {
			return dal.NewRecordWithIncompleteKey(registrationsCollection, reflect.String, new(registrationDBO))
		})

	records, err := dal.ExecuteQueryAndReadAllToRecords(ctx, q, s.db)
	if err != nil {
		return nil, fmt.Errorf("failed to list registrations: %w", err)
	}
	registrations := make([]Registration, 0, len(records))
	for _, rec := range records {
		id, _ := rec.Key().ID.(string)
		dbo := rec.Data().(*registrationDBO)
		registrations = append(registrations, dbo.toRegistration(id))
	}
	sort.Slice(registrations, func(i, j int) bool {
		return registrations[i].CreatedAt.After(registrations[j].CreatedAt)
	})
	return registrations, nil
}
