package kidsclub

import (
	"context"
	"errors"
	"reflect"
	"testing"
	"time"

	"github.com/dal-go/dalgo/dal"
	"github.com/dal-go/record"
	dto4kidsclub "github.com/sneat-co/sneat-ext-contracts/kids-club/dto4kidsclub"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
)

func newTestRegistration(id, clubID string, createdAt time.Time) Registration {
	return Registration{
		ID:        id,
		ClubID:    clubID,
		SpaceID:   "s1",
		ParentUID: "parent1",
		Children: []dto4kidsclub.Child{
			{Name: "Alice", BirthYear: 2019, Gender: "f"},
		},
		EmergencyContactName:  "Bob Parent",
		EmergencyContactPhone: "+1-555-0100",
		Pickups:               []string{"Bob Parent", "Aunt Sue"},
		Consent: dto4kidsclub.ConsentAcceptance{
			Version:    "v1",
			AcceptedAt: createdAt,
			ByUID:      "parent1",
		},
		CreatedAt: createdAt,
	}
}

// TestRegistrationStore_ListByClub_FiltersAndOrdersNewestFirst proves
// ListByClub returns only the registrations of the requested club, in the
// same space, ordered newest-first by CreatedAt, with children/consent
// fields intact.
func TestRegistrationStore_ListByClub_FiltersAndOrdersNewestFirst(t *testing.T) {
	s := NewDalgoRegistrationStore(sneatcoretesting.NewMemoryDB())
	ctx := context.Background()

	older := newTestRegistration("r1", "c1", time.Date(2026, 7, 1, 9, 0, 0, 0, time.UTC))
	newer := newTestRegistration("r2", "c1", time.Date(2026, 7, 2, 9, 0, 0, 0, time.UTC))
	other := newTestRegistration("r3", "c2", time.Date(2026, 7, 2, 10, 0, 0, 0, time.UTC))

	for _, r := range []Registration{older, newer, other} {
		if err := s.Create(ctx, r); err != nil {
			t.Fatalf("create %s: %v", r.ID, err)
		}
	}

	got, err := s.ListByClub(ctx, "s1", "c1")
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if len(got) != 2 {
		t.Fatalf("expected 2 registrations for c1, got %d: %+v", len(got), got)
	}
	if got[0].ID != "r2" || got[1].ID != "r1" {
		t.Fatalf("expected newest-first order [r2, r1], got [%s, %s]", got[0].ID, got[1].ID)
	}
	if !reflect.DeepEqual(got[0], newer) {
		t.Fatalf("round-trip mismatch for newest registration: %+v", got[0])
	}
	if !reflect.DeepEqual(got[1], older) {
		t.Fatalf("round-trip mismatch for older registration: %+v", got[1])
	}
}

// TestRegistrationStore_ListByClub_FiltersBySpaceToo proves ListByClub scopes
// its query to the given spaceID as well as clubID: a club id colliding
// across spaces (or, under dalgo2memory, any registration sharing the same
// clubID) in a different space must never be returned.
func TestRegistrationStore_ListByClub_FiltersBySpaceToo(t *testing.T) {
	s := NewDalgoRegistrationStore(sneatcoretesting.NewMemoryDB())
	ctx := context.Background()

	spaceA := newTestRegistration("r1", "clubX", time.Date(2026, 7, 1, 9, 0, 0, 0, time.UTC))
	spaceB := newTestRegistration("r2", "clubX", time.Date(2026, 7, 2, 9, 0, 0, 0, time.UTC))
	spaceB.SpaceID = "s2"

	for _, r := range []Registration{spaceA, spaceB} {
		if err := s.Create(ctx, r); err != nil {
			t.Fatalf("create %s: %v", r.ID, err)
		}
	}

	got, err := s.ListByClub(ctx, "s1", "clubX")
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if len(got) != 1 || got[0].ID != "r1" {
		t.Fatalf("expected only s1's registration [r1], got %+v", got)
	}
}

func TestRegistrationStore_Errors(t *testing.T) {
	ctx := context.Background()

	// 1. Create error
	setErr := errors.New("set failed")
	cdbSet := customDB{
		DB: sneatcoretesting.NewMemoryDB(),
		mockReadwriteTx: func(ctx context.Context, f dal.RWTxWorker, options ...dal.TransactionOption) error {
			return f(ctx, customReadwriteTransaction{
				mockSet: func(ctx context.Context, r record.Record) error {
					return setErr
				},
			})
		},
	}
	s := NewDalgoRegistrationStore(cdbSet)
	r := newTestRegistration("r1", "c1", time.Now())
	if err := s.Create(ctx, r); !errors.Is(err, setErr) {
		t.Fatalf("expected setErr on Create, got %v", err)
	}

	// 2. ListByClub query error
	queryErr := errors.New("query failed")
	cdbQuery := customDB{
		DB: sneatcoretesting.NewMemoryDB(),
		mockExecuteQueryToRecordsReader: func(ctx context.Context, query dal.Query) (dal.RecordsReader, error) {
			return nil, queryErr
		},
	}
	sQuery := NewDalgoRegistrationStore(cdbQuery)
	if _, err := sQuery.ListByClub(ctx, "s1", "c1"); !errors.Is(err, queryErr) {
		t.Fatalf("expected queryErr on ListByClub, got %v", err)
	}
}
