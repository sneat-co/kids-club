package kidsclub

import (
	"context"
	"errors"
	"testing"
	"time"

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
