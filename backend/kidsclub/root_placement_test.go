// Copyright 2026 Sneat Co.
package kidsclub

import (
	"context"
	"testing"

	"github.com/dal-go/record"
	"github.com/sneat-co/sneat-go-core/firestorepolicy"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
)

func TestClubCreateAndPublicResolutionUseApprovedRoots(t *testing.T) {
	raw := sneatcoretesting.NewMemoryDB()
	db, err := firestorepolicy.ProtectRootCollections(raw)
	if err != nil {
		t.Fatal(err)
	}
	store := NewDalgoClubStore(db)
	ctx := context.Background()
	club := newTestClub()
	if err = store.Create(ctx, club); err != nil {
		t.Fatal(err)
	}
	saved, err := store.Get(ctx, club.SpaceID, club.ID)
	if err != nil || saved != club {
		t.Fatalf("space club = %+v, %v", saved, err)
	}
	public, err := NewDalgoClubStore(db).ResolvePublic(ctx, club.ID)
	if err != nil || public != club {
		t.Fatalf("public club = %+v, %v", public, err)
	}
	ext := record.NewKeyWithID("ext", "kidsclub")
	projected := record.NewRecordWithData(record.NewKeyWithParentAndID(ext, "publicClubs", club.ID), new(clubDBO))
	if err = raw.Get(ctx, projected); err != nil {
		t.Fatalf("extension lookup missing: %v", err)
	}
	legacy := record.NewRecordWithData(record.NewKeyWithID("kidsClubs", club.ID), new(clubDBO))
	if err = raw.Get(ctx, legacy); !record.IsNotFound(err) {
		t.Fatalf("unexpected legacy lookup write: %v", err)
	}
	if _, err = store.Get(ctx, "another-space", club.ID); err != ErrNotFound {
		t.Fatalf("wrong-space club = %v", err)
	}
}
