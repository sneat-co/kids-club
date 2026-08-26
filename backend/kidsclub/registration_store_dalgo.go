package kidsclub

import (
	"context"
	"fmt"
	"reflect"
	"sort"
	"time"

	"github.com/dal-go/dalgo/dal"
	"github.com/dal-go/record"
	dto4kidsclub "github.com/sneat-co/sneat-ext-contracts/kids-club/dto4kidsclub"
)

// registrationsCollection is the module-level collection holding all of a
// space's registrations, a sibling of clubsCollection:
// /spaces/{spaceID}/ext/kidsclub/registrations.
const registrationsCollection = "registrations"

// registrationDBO is the persisted representation of a Registration. clubID
// and spaceID are denormalised onto the record so the roster query can
// filter by the owning club (Firestore scopes sub-collection queries by the
// parent path; the in-memory adapter keys collections by name only, so these
// fields keep the two backends consistent) — same rationale as eventius's
// invitationDBO.
// firestore struct tags (NOT json): the Firestore Go client
// (cloud.google.com/go/firestore) maps struct fields to document fields via
// its own "firestore:" tag, ignoring "json:" entirely (see its doc.go) — so
// without these, every field here would persist under its literal Go name
// (PascalCase: "SpaceID", "ClubID", …), silently breaking ListByClub's
// WhereField("spaceID", …) / WhereField("clubID", …) query below (0 results,
// no error — a real Firestore doc with a "SpaceID" field just never matches
// a query for "spaceID"). Confirmed via a REST dump of a written doc while
// chasing the roster e2e always coming back empty despite a successful
// registration create.
type registrationDBO struct {
	ClubID                string                         `json:"clubID" firestore:"clubID"`
	SpaceID               string                         `json:"spaceID" firestore:"spaceID"`
	ParentUID             string                         `json:"parentUID" firestore:"parentUID"`
	Children              []dto4kidsclub.Child           `json:"children" firestore:"children"`
	EmergencyContactName  string                         `json:"emergencyContactName" firestore:"emergencyContactName"`
	EmergencyContactPhone string                         `json:"emergencyContactPhone" firestore:"emergencyContactPhone"`
	Pickups               []string                       `json:"pickups" firestore:"pickups"`
	Consent               dto4kidsclub.ConsentAcceptance `json:"consent" firestore:"consent"`
	CreatedAt             time.Time                      `json:"createdAt" firestore:"createdAt"`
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

// registrationsCollectionRef is the dalgo collection ref for a space's
// registrations, parented at /spaces/{spaceID}/ext/kidsclub — a sibling of
// clubsCollection, not nested under a club. A registration's club is only
// recorded via the denormalised clubID DBO field, filtered on in ListByClub.
func registrationsCollectionRef(spaceID string) dal.CollectionRef {
	spaceKey := record.NewKeyWithID(spacesCollection, spaceID)
	moduleKey := record.NewKeyWithParentAndID(spaceKey, extCollection, moduleID)
	return dal.NewCollectionRef(registrationsCollection, "", moduleKey)
}

// registrationKey builds the dalgo key for one registration at
// /spaces/{spaceID}/ext/kidsclub/registrations/{registrationID}.
func registrationKey(spaceID, registrationID string) *record.Key {
	spaceKey := record.NewKeyWithID(spacesCollection, spaceID)
	moduleKey := record.NewKeyWithParentAndID(spaceKey, extCollection, moduleID)
	return record.NewKeyWithParentAndID(moduleKey, registrationsCollection, registrationID)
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
		// SetError(nil): see the matching comment in club_store_dalgo.go's
		// Create() — required for dalgo2firestore's tx.Set(), which panics on a
		// record that was never Get()-populated or explicitly cleared.
		rec := record.NewRecordWithData(registrationKey(r.SpaceID, r.ID), &dbo).SetError(nil)
		if err := tx.Set(ctx, rec); err != nil {
			return fmt.Errorf("failed to persist registration: %w", err)
		}
		return nil
	})
}

func (s *dalgoRegistrationStore) ListByClub(ctx context.Context, spaceID, clubID string) ([]Registration, error) {
	q := dal.From(registrationsCollectionRef(spaceID)).NewQuery().
		WhereField("spaceID", dal.Equal, spaceID).
		WhereField("clubID", dal.Equal, clubID).
		SelectIntoRecord(func() record.Record {
			return record.NewRecordWithIncompleteKey(registrationsCollection, reflect.String, new(registrationDBO))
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
