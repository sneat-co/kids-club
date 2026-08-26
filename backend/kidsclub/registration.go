package kidsclub

import (
	"context"
	"time"

	dto4kidsclub "github.com/sneat-co/sneat-ext-contracts/kids-club/dto4kidsclub"
)

// Registration is a parent's submission of one or more children to a club,
// including the emergency contact, pickup list, and consent acceptance
// recorded at submission time.
type Registration struct {
	ID                    string
	ClubID                string
	SpaceID               string
	ParentUID             string
	Children              []dto4kidsclub.Child
	EmergencyContactName  string
	EmergencyContactPhone string
	Pickups               []string
	Consent               dto4kidsclub.ConsentAcceptance
	CreatedAt             time.Time
}

// RegistrationStore persists registrations as a child collection of the
// club, keyed by (spaceID, clubID, registrationID).
type RegistrationStore interface {
	Create(ctx context.Context, r Registration) error
	// ListByClub returns a club's registrations, newest-first by CreatedAt.
	ListByClub(ctx context.Context, spaceID, clubID string) ([]Registration, error)
}
