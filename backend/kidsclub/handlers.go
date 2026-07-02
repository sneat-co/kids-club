package kidsclub

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	dto4kidsclub "github.com/sneat-co/kids-club-contract/backend/dto4kidsclub"
)

// initialConsentVersion is the club consent version stamped at create. This
// slice has no consent-versioning UI, so it is fixed.
const initialConsentVersion = "v1"

// maxTitleLen caps a club title's length.
const maxTitleLen = 200

// maxChildren caps how many children one registration may submit.
const maxChildren = 6

// maxChildAge bounds a child's birth year: birthYear must be within
// [currentYear-maxChildAge, currentYear].
const maxChildAge = 21

// Handler wires the kidsclub HTTP endpoints onto the stores with the
// auth/membership ports. It implements the operations in
// kids-club-contract/typespec/api4kidsclub.tsp.
type Handler struct {
	clubs      ClubStore
	regs       RegistrationStore
	membership Membership
	identity   UserIdentity
	now        func() time.Time
	newID      func() string
}

// NewHandler builds a Handler. now and newID may be nil, in which case
// production defaults (wall clock, random hex id) are used.
func NewHandler(clubs ClubStore, regs RegistrationStore, membership Membership, identity UserIdentity, now func() time.Time, newID func() string) *Handler {
	if now == nil {
		now = time.Now
	}
	if newID == nil {
		newID = randomID
	}
	return &Handler{clubs: clubs, regs: regs, membership: membership, identity: identity, now: now, newID: newID}
}

func randomID() string {
	var b [12]byte
	_, _ = rand.Read(b[:])
	return hex.EncodeToString(b[:])
}

// Register mounts the kidsclub routes. Route shapes are frozen in
// kids-club-contract/typespec/api4kidsclub.tsp.
func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("POST /v0/api4kidsclub/spaces/{spaceID}/clubs", h.createClub)
	// getClubPublic is PUBLIC: no bearer — clubID possession is the gate,
	// and the response is the public projection only.
	mux.HandleFunc("GET /v0/api4kidsclub/clubs/{clubID}", h.getClubPublic)
	mux.HandleFunc("POST /v0/api4kidsclub/clubs/{clubID}/registrations", h.createRegistration)
	mux.HandleFunc("GET /v0/api4kidsclub/spaces/{spaceID}/clubs/{clubID}/registrations", h.listRegistrations)
}

// --- handlers ---

// createClub creates a club in the operator's business space. The caller must
// be a member of the space.
func (h *Handler) createClub(w http.ResponseWriter, r *http.Request) {
	spaceID := r.PathValue("spaceID")

	userID, ok := h.requireMember(w, r, spaceID)
	if !ok {
		return
	}

	var body dto4kidsclub.CreateClubRequest
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "bad_request", "invalid JSON body")
		return
	}
	title := strings.TrimSpace(body.Title)
	if title == "" {
		writeError(w, http.StatusBadRequest, "bad_request", "title is required")
		return
	}
	if len(title) > maxTitleLen {
		writeError(w, http.StatusBadRequest, "bad_request", "title must be at most 200 characters")
		return
	}
	if strings.TrimSpace(body.ConsentText) == "" {
		writeError(w, http.StatusBadRequest, "bad_request", "consentText is required")
		return
	}

	club := Club{
		ID:             h.newID(),
		SpaceID:        spaceID,
		Title:          title,
		Venue:          strings.TrimSpace(body.Venue),
		ConsentVersion: initialConsentVersion,
		ConsentText:    body.ConsentText,
		CreatedBy:      userID,
		CreatedAt:      h.now().UTC(),
	}
	if err := h.clubs.Create(r.Context(), club); err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "failed to persist club")
		return
	}
	writeJSON(w, http.StatusCreated, dto4kidsclub.CreateClubResponse{
		ID:         club.ID,
		PublicPath: "/club/" + club.ID,
	})
}

// getClubPublic returns the public projection of a club, resolved by id alone.
// PUBLIC: no auth — the response must never carry the owning space or creator.
func (h *Handler) getClubPublic(w http.ResponseWriter, r *http.Request) {
	clubID := r.PathValue("clubID")

	club, err := h.clubs.ResolvePublic(r.Context(), clubID)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			writeError(w, http.StatusNotFound, "not_found", "club not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "internal", "failed to read club")
		return
	}
	writeJSON(w, http.StatusOK, dto4kidsclub.ClubPublic{
		ID:             club.ID,
		Title:          club.Title,
		Venue:          club.Venue,
		ConsentVersion: club.ConsentVersion,
		ConsentText:    club.ConsentText,
	})
}

// createRegistration submits children to a club. Any authenticated user may
// register; the club is resolved via the public lookup (clubID possession is
// the gate). The accepted consent version must match the club's current one.
func (h *Handler) createRegistration(w http.ResponseWriter, r *http.Request) {
	clubID := r.PathValue("clubID")

	userID, ok := h.caller(r)
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "missing or invalid bearer token")
		return
	}

	club, err := h.clubs.ResolvePublic(r.Context(), clubID)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			writeError(w, http.StatusNotFound, "not_found", "club not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "internal", "failed to read club")
		return
	}

	var body dto4kidsclub.RegistrationRequest
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "bad_request", "invalid JSON body")
		return
	}
	now := h.now().UTC()
	if msg, ok := validateRegistration(body, now.Year()); !ok {
		writeError(w, http.StatusBadRequest, "bad_request", msg)
		return
	}
	if body.AcceptedConsentVersion != club.ConsentVersion {
		writeError(w, http.StatusConflict, "conflict", "acceptedConsentVersion does not match the club's current consent version")
		return
	}

	reg := Registration{
		ID:                    h.newID(),
		ClubID:                club.ID,
		SpaceID:               club.SpaceID,
		ParentUID:             userID,
		Children:              body.Children,
		EmergencyContactName:  strings.TrimSpace(body.EmergencyContactName),
		EmergencyContactPhone: strings.TrimSpace(body.EmergencyContactPhone),
		Pickups:               body.Pickups,
		Consent: dto4kidsclub.ConsentAcceptance{
			Version:    club.ConsentVersion,
			AcceptedAt: now,
			ByUID:      userID,
		},
		CreatedAt: now,
	}
	if err := h.regs.Create(r.Context(), reg); err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "failed to persist registration")
		return
	}
	writeJSON(w, http.StatusCreated, dto4kidsclub.RegistrationResponse{ID: reg.ID})
}

// validateRegistration applies the server-side registration rules. On failure
// it returns the message for the 400 response and ok=false.
func validateRegistration(body dto4kidsclub.RegistrationRequest, currentYear int) (string, bool) {
	if len(body.Children) < 1 || len(body.Children) > maxChildren {
		return "children must contain between 1 and 6 entries", false
	}
	for _, c := range body.Children {
		if strings.TrimSpace(c.Name) == "" {
			return "each child requires a name", false
		}
		if c.BirthYear < currentYear-maxChildAge || c.BirthYear > currentYear {
			return "child birthYear is out of range", false
		}
	}
	if strings.TrimSpace(body.EmergencyContactName) == "" {
		return "emergencyContactName is required", false
	}
	if strings.TrimSpace(body.EmergencyContactPhone) == "" {
		return "emergencyContactPhone is required", false
	}
	return "", true
}

// listRegistrations returns the club's roster, newest-first. The caller must
// be a member of the owning space.
func (h *Handler) listRegistrations(w http.ResponseWriter, r *http.Request) {
	spaceID := r.PathValue("spaceID")
	clubID := r.PathValue("clubID")

	if _, ok := h.requireMember(w, r, spaceID); !ok {
		return
	}

	club, err := h.clubs.Get(r.Context(), spaceID, clubID)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			writeError(w, http.StatusNotFound, "not_found", "club not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "internal", "failed to read club")
		return
	}
	if club.SpaceID != spaceID {
		// dalgo2memory keys collections by name and ignores the parent path, so
		// Get can resolve a clubID that actually belongs to another space; the
		// denormalised SpaceID field is the real ownership check (mirrors
		// eventius's ListByEvent double WHERE).
		writeError(w, http.StatusNotFound, "not_found", "club not found")
		return
	}

	registrations, err := h.regs.ListByClub(r.Context(), spaceID, clubID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "failed to list registrations")
		return
	}
	entries := make([]dto4kidsclub.RosterEntry, 0, len(registrations))
	for _, reg := range registrations {
		entries = append(entries, dto4kidsclub.RosterEntry{
			ID:                    reg.ID,
			Children:              reg.Children,
			EmergencyContactName:  reg.EmergencyContactName,
			EmergencyContactPhone: reg.EmergencyContactPhone,
			Pickups:               reg.Pickups,
			Consent:               reg.Consent,
			CreatedAt:             reg.CreatedAt,
		})
	}
	writeJSON(w, http.StatusOK, entries)
}

// requireMember authenticates the caller and enforces space membership. On any
// failure it writes the error response and returns ok=false.
func (h *Handler) requireMember(w http.ResponseWriter, r *http.Request, spaceID string) (string, bool) {
	userID, ok := h.caller(r)
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "missing or invalid bearer token")
		return "", false
	}
	member, err := h.membership.IsMember(r.Context(), userID, spaceID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "membership check failed")
		return "", false
	}
	if !member {
		writeError(w, http.StatusForbidden, "forbidden", "caller is not a member of the space")
		return "", false
	}
	return userID, true
}

// caller extracts the authenticated userID from the Authorization header.
func (h *Handler) caller(r *http.Request) (string, bool) {
	token := strings.TrimSpace(strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer "))
	return h.identity.UserID(r.Context(), token)
}

// --- response helpers ---

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]string{"code": code, "message": message})
}
