// Package kidsclub implements the Kids Club extension backend: club setup,
// parent registration, and the operator roster. Spec:
// backstage spec/features/eventius/kids-club (prototype slice — see the
// 2026-07-02 design doc in backstage/docs/superpowers/specs).
package kidsclub

import (
	"context"
	"errors"
	"time"
)

var (
	ErrNotFound     = errors.New("not found")
	ErrUnauthorized = errors.New("unauthorized")
	ErrForbidden    = errors.New("forbidden")
	ErrInvalid      = errors.New("invalid request")
)

// Club is a kids club living in an operator's business space.
type Club struct {
	ID             string
	SpaceID        string
	Title          string
	Venue          string
	ConsentVersion string
	ConsentText    string
	CreatedBy      string
	CreatedAt      time.Time
}

// ClubStore persists clubs. ResolvePublic finds a club by id alone (the
// public club page has no space context) via an ext/kidsclub/publicClubs lookup record
// written in the same transaction as Create.
type ClubStore interface {
	Create(ctx context.Context, c Club) error
	Get(ctx context.Context, spaceID, clubID string) (Club, error)
	ResolvePublic(ctx context.Context, clubID string) (Club, error)
}
