package kidsclub

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/dal-go/dalgo/dal"
	"github.com/dal-go/record"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
)

func newTestClub() Club {
	return Club{
		ID: "c1", SpaceID: "s1", Title: "Hotel Kids Club", Venue: "hotel",
		ConsentVersion: "v1", ConsentText: "I agree.",
		CreatedBy: "u1", CreatedAt: time.Date(2026, 7, 2, 10, 0, 0, 0, time.UTC),
	}
}

func TestClubStoreCreateGet(t *testing.T) {
	s := NewDalgoClubStore(sneatcoretesting.NewMemoryDB())
	ctx := context.Background()
	if err := s.Create(ctx, newTestClub()); err != nil {
		t.Fatal(err)
	}
	got, err := s.Get(ctx, "s1", "c1")
	if err != nil {
		t.Fatal(err)
	}
	if got != newTestClub() {
		t.Fatalf("round-trip mismatch: %+v", got)
	}
}

func TestClubStoreGetMissing(t *testing.T) {
	s := NewDalgoClubStore(sneatcoretesting.NewMemoryDB())
	if _, err := s.Get(context.Background(), "s1", "nope"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("want ErrNotFound, got %v", err)
	}
}

func TestClubStoreResolvePublic(t *testing.T) {
	s := NewDalgoClubStore(sneatcoretesting.NewMemoryDB())
	ctx := context.Background()
	if err := s.Create(ctx, newTestClub()); err != nil {
		t.Fatal(err)
	}
	got, err := s.ResolvePublic(ctx, "c1") // no spaceID — the public path
	if err != nil {
		t.Fatal(err)
	}
	if got.SpaceID != "s1" || got.Title != "Hotel Kids Club" {
		t.Fatalf("resolve mismatch: %+v", got)
	}
	if _, err := s.ResolvePublic(ctx, "nope"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("want ErrNotFound, got %v", err)
	}
}

func TestClubStore_Errors(t *testing.T) {
	ctx := context.Background()

	// 1. Create error on first tx.Set
	setErr := errors.New("set failed")
	cdbSet1 := customDB{
		DB: sneatcoretesting.NewMemoryDB(),
		mockReadwriteTx: func(ctx context.Context, f dal.RWTxWorker, options ...dal.TransactionOption) error {
			return f(ctx, customReadwriteTransaction{
				mockSet: func(ctx context.Context, r record.Record) error {
					return setErr
				},
			})
		},
	}
	s := NewDalgoClubStore(cdbSet1)
	if err := s.Create(ctx, newTestClub()); !errors.Is(err, setErr) {
		t.Fatalf("expected setErr on 1st set, got %v", err)
	}

	// 2. Create error on second tx.Set
	callCount := 0
	cdbSet2 := customDB{
		DB: sneatcoretesting.NewMemoryDB(),
		mockReadwriteTx: func(ctx context.Context, f dal.RWTxWorker, options ...dal.TransactionOption) error {
			return f(ctx, customReadwriteTransaction{
				mockSet: func(ctx context.Context, r record.Record) error {
					callCount++
					if callCount == 2 {
						return setErr
					}
					return nil
				},
			})
		},
	}
	s2 := NewDalgoClubStore(cdbSet2)
	if err := s2.Create(ctx, newTestClub()); !errors.Is(err, setErr) {
		t.Fatalf("expected setErr on 2nd set, got %v", err)
	}

	// 3. Get error on tx.Get
	getErr := errors.New("get failed")
	cdbGet := customDB{
		DB: sneatcoretesting.NewMemoryDB(),
		mockReadonlyTx: func(ctx context.Context, f dal.ROTxWorker, options ...dal.TransactionOption) error {
			return f(ctx, customReadTransaction{
				mockGet: func(ctx context.Context, r record.Record) error {
					return getErr
				},
			})
		},
	}
	sGet := NewDalgoClubStore(cdbGet)
	if _, err := sGet.Get(ctx, "s1", "c1"); !errors.Is(err, getErr) {
		t.Fatalf("expected getErr, got %v", err)
	}

	// 4. Get !rec.Exists()
	cdbGetNotExists := customDB{
		DB: sneatcoretesting.NewMemoryDB(),
		mockReadonlyTx: func(ctx context.Context, f dal.ROTxWorker, options ...dal.TransactionOption) error {
			return f(ctx, customReadTransaction{
				mockGet: func(ctx context.Context, r record.Record) error {
					r.SetError(record.ErrRecordNotFound)
					return nil
				},
			})
		},
	}
	sGetNotExists := NewDalgoClubStore(cdbGetNotExists)
	if _, err := sGetNotExists.Get(ctx, "s1", "c1"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound for !rec.Exists(), got %v", err)
	}

	// 5. ResolvePublic error on tx.Get
	sResolveErr := NewDalgoClubStore(cdbGet)
	if _, err := sResolveErr.ResolvePublic(ctx, "c1"); !errors.Is(err, getErr) {
		t.Fatalf("expected getErr on ResolvePublic, got %v", err)
	}

	// 6. ResolvePublic !rec.Exists()
	sResolveNotExists := NewDalgoClubStore(cdbGetNotExists)
	if _, err := sResolveNotExists.ResolvePublic(ctx, "c1"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound on ResolvePublic !rec.Exists(), got %v", err)
	}
}
