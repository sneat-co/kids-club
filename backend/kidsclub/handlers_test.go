package kidsclub

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	dto4kidsclub "github.com/sneat-co/sneat-ext-contracts/kids-club/dto4kidsclub"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
)

// --- test fakes for the auth/membership ports ---

// fakeMembership treats every (userID, spaceID) pair in members as a member.
type fakeMembership struct {
	members map[string]bool // key: userID+"@"+spaceID
}

func (m fakeMembership) IsMember(_ context.Context, userID, spaceID string) (bool, error) {
	return m.members[userID+"@"+spaceID], nil
}

type fakeMembershipWithError struct {
	err error
}

func (f fakeMembershipWithError) IsMember(_ context.Context, _, _ string) (bool, error) {
	return false, f.err
}

type mockClubStore struct {
	create        func(ctx context.Context, c Club) error
	get           func(ctx context.Context, spaceID, clubID string) (Club, error)
	resolvePublic func(ctx context.Context, clubID string) (Club, error)
}

func (m mockClubStore) Create(ctx context.Context, c Club) error {
	if m.create != nil {
		return m.create(ctx, c)
	}
	return nil
}

func (m mockClubStore) Get(ctx context.Context, spaceID, clubID string) (Club, error) {
	if m.get != nil {
		return m.get(ctx, spaceID, clubID)
	}
	return Club{}, nil
}

func (m mockClubStore) ResolvePublic(ctx context.Context, clubID string) (Club, error) {
	if m.resolvePublic != nil {
		return m.resolvePublic(ctx, clubID)
	}
	return Club{}, nil
}

type mockRegistrationStore struct {
	create     func(ctx context.Context, r Registration) error
	listByClub func(ctx context.Context, spaceID, clubID string) ([]Registration, error)
}

func (m mockRegistrationStore) Create(ctx context.Context, r Registration) error {
	if m.create != nil {
		return m.create(ctx, r)
	}
	return nil
}

func (m mockRegistrationStore) ListByClub(ctx context.Context, spaceID, clubID string) ([]Registration, error) {
	if m.listByClub != nil {
		return m.listByClub(ctx, spaceID, clubID)
	}
	return nil, nil
}

// fakeIdentity maps a bearer token directly to a userID; empty token => no user.
type fakeIdentity struct{}

func (fakeIdentity) UserID(_ context.Context, token string) (string, bool) {
	if token == "" {
		return "", false
	}
	return token, true // token == userID, for test convenience
}

// fixedClock returns a deterministic time.
type fixedClock struct{ t time.Time }

func (c *fixedClock) now() time.Time { return c.t }

// newSeqIDGen yields id1, id2, ... so tests can address created resources.
func newSeqIDGen() func() string {
	n := 0
	return func() string {
		n++
		return "id" + itoa(n)
	}
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	var b []byte
	for n > 0 {
		b = append([]byte{byte('0' + n%10)}, b...)
		n /= 10
	}
	return string(b)
}

func newTestServer(t *testing.T, members map[string]bool, clk *fixedClock) (*httptest.Server, ClubStore, RegistrationStore) {
	t.Helper()
	db := sneatcoretesting.NewMemoryDB()
	clubs := NewDalgoClubStore(db)
	regs := NewDalgoRegistrationStore(db)
	h := NewHandler(clubs, regs, fakeMembership{members: members}, fakeIdentity{}, clk.now, newSeqIDGen())
	mux := http.NewServeMux()
	h.Register(mux)
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)
	return srv, clubs, regs
}

func doReq(t *testing.T, method, url, bearer string, body any) *http.Response {
	t.Helper()
	var rdr *bytes.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal body: %v", err)
		}
		rdr = bytes.NewReader(raw)
	} else {
		rdr = bytes.NewReader(nil)
	}
	req, err := http.NewRequest(method, url, rdr)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	if bearer != "" {
		req.Header.Set("Authorization", "Bearer "+bearer)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("do request: %v", err)
	}
	return resp
}

func postRaw(t *testing.T, method, url, bearer, raw string) *http.Response {
	t.Helper()
	req, err := http.NewRequest(method, url, bytes.NewReader([]byte(raw)))
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	if bearer != "" {
		req.Header.Set("Authorization", "Bearer "+bearer)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("do request: %v", err)
	}
	return resp
}

func decodeJSON(t *testing.T, resp *http.Response) map[string]any {
	t.Helper()
	defer closeResponseBody(t, resp)
	var m map[string]any
	if err := json.NewDecoder(resp.Body).Decode(&m); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	return m
}

func decodeRawJSON(t *testing.T, resp *http.Response) []byte {
	t.Helper()
	defer closeResponseBody(t, resp)
	var buf bytes.Buffer
	if _, err := buf.ReadFrom(resp.Body); err != nil {
		t.Fatalf("read response: %v", err)
	}
	return buf.Bytes()
}

func closeResponseBody(t *testing.T, resp *http.Response) {
	t.Helper()
	if err := resp.Body.Close(); err != nil {
		t.Errorf("close response body: %v", err)
	}
}

const testClock = "2026-07-02T10:00:00Z"

func testTime(t *testing.T) time.Time {
	t.Helper()
	tt, err := time.Parse(time.RFC3339, testClock)
	if err != nil {
		t.Fatalf("parse test time: %v", err)
	}
	return tt
}

// createClubDirect creates a club via the HTTP endpoint and returns its id.
func createClubDirect(t *testing.T, srvURL, space, host string) string {
	t.Helper()
	resp := doReq(t, http.MethodPost, srvURL+"/v0/api4kidsclub/spaces/"+space+"/clubs", host, dto4kidsclub.CreateClubRequest{
		Title: "Hotel Kids Club", Venue: "hotel", ConsentText: "I agree to the waiver.",
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("create club: expected 201, got %d", resp.StatusCode)
	}
	body := decodeJSON(t, resp)
	id, _ := body["id"].(string)
	if id == "" {
		t.Fatalf("create club: missing id in response %#v", body)
	}
	return id
}

func validRegistrationBody() dto4kidsclub.RegistrationRequest {
	return dto4kidsclub.RegistrationRequest{
		Children: []dto4kidsclub.Child{
			{Name: "Alice", BirthYear: 2018},
		},
		EmergencyContactName:   "Bob Parent",
		EmergencyContactPhone:  "+1-555-0100",
		Pickups:                []string{"Bob Parent"},
		AcceptedConsentVersion: "v1",
	}
}

// --- 1. createClub happy path ---

func TestCreateClub_MemberCreates201(t *testing.T) {
	const host, space = "hostA", "spaceA"
	clk := &fixedClock{t: testTime(t)}
	srv, _, _ := newTestServer(t, map[string]bool{host + "@" + space: true}, clk)

	resp := doReq(t, http.MethodPost, srv.URL+"/v0/api4kidsclub/spaces/"+space+"/clubs", host, dto4kidsclub.CreateClubRequest{
		Title: "T", Venue: "hotel", ConsentText: "I agree",
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201, got %d", resp.StatusCode)
	}
	body := decodeJSON(t, resp)
	id, _ := body["id"].(string)
	if id == "" {
		t.Fatalf("expected non-empty id, got %#v", body)
	}
	if body["publicPath"] != "/club/"+id {
		t.Fatalf("expected publicPath /club/%s, got %v", id, body["publicPath"])
	}
}

// --- 2. createClub auth gates ---

func TestCreateClub_AuthGates(t *testing.T) {
	const host, stranger, space = "hostA", "stranger", "spaceA"
	clk := &fixedClock{t: testTime(t)}
	srv, _, _ := newTestServer(t, map[string]bool{host + "@" + space: true}, clk)
	url := srv.URL + "/v0/api4kidsclub/spaces/" + space + "/clubs"
	reqBody := dto4kidsclub.CreateClubRequest{Title: "T", ConsentText: "I agree"}

	if r := doReq(t, http.MethodPost, url, "", reqBody); r.StatusCode != http.StatusUnauthorized {
		closeResponseBody(t, r)
		t.Fatalf("no bearer: expected 401, got %d", r.StatusCode)
	}
	if r := doReq(t, http.MethodPost, url, stranger, reqBody); r.StatusCode != http.StatusForbidden {
		closeResponseBody(t, r)
		t.Fatalf("non-member: expected 403, got %d", r.StatusCode)
	}
}

// --- 3. createClub validation ---

func TestCreateClub_RejectsEmptyTitleOrConsentText(t *testing.T) {
	const host, space = "hostA", "spaceA"
	clk := &fixedClock{t: testTime(t)}
	srv, _, _ := newTestServer(t, map[string]bool{host + "@" + space: true}, clk)
	url := srv.URL + "/v0/api4kidsclub/spaces/" + space + "/clubs"

	cases := []dto4kidsclub.CreateClubRequest{
		{Title: "", ConsentText: "I agree"},
		{Title: "T", ConsentText: ""},
	}
	for _, body := range cases {
		resp := doReq(t, http.MethodPost, url, host, body)
		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("expected 400 for %#v, got %d", body, resp.StatusCode)
		}
		closeResponseBody(t, resp)
	}
}

func TestCreateClub_RejectsTitleOver200Chars(t *testing.T) {
	const host, space = "hostA", "spaceA"
	clk := &fixedClock{t: testTime(t)}
	srv, _, _ := newTestServer(t, map[string]bool{host + "@" + space: true}, clk)
	url := srv.URL + "/v0/api4kidsclub/spaces/" + space + "/clubs"

	long := make([]byte, 201)
	for i := range long {
		long[i] = 'x'
	}
	resp := doReq(t, http.MethodPost, url, host, dto4kidsclub.CreateClubRequest{Title: string(long), ConsentText: "I agree"})
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for over-long title, got %d", resp.StatusCode)
	}
	closeResponseBody(t, resp)
}

func TestCreateClub_RejectsInvalidJSON(t *testing.T) {
	const host, space = "hostA", "spaceA"
	clk := &fixedClock{t: testTime(t)}
	srv, _, _ := newTestServer(t, map[string]bool{host + "@" + space: true}, clk)
	url := srv.URL + "/v0/api4kidsclub/spaces/" + space + "/clubs"

	resp := postRaw(t, http.MethodPost, url, host, "{not json")
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid JSON, got %d", resp.StatusCode)
	}
	closeResponseBody(t, resp)
}

// --- 4. getClubPublic happy path + projection ---

func TestGetClubPublic_ReturnsOnlyPublicFields(t *testing.T) {
	const host, space = "hostA", "spaceA"
	clk := &fixedClock{t: testTime(t)}
	srv, _, _ := newTestServer(t, map[string]bool{host + "@" + space: true}, clk)
	clubID := createClubDirect(t, srv.URL, space, host)

	resp := doReq(t, http.MethodGet, srv.URL+"/v0/api4kidsclub/clubs/"+clubID, "", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200, got %d", resp.StatusCode)
	}
	raw := decodeRawJSON(t, resp)
	var m map[string]any
	if err := json.Unmarshal(raw, &m); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if m["id"] != clubID {
		t.Fatalf("expected id %s, got %v", clubID, m["id"])
	}
	if m["title"] != "Hotel Kids Club" {
		t.Fatalf("expected title, got %v", m["title"])
	}
	if m["venue"] != "hotel" {
		t.Fatalf("expected venue, got %v", m["venue"])
	}
	if m["consentVersion"] != "v1" {
		t.Fatalf("expected consentVersion v1, got %v", m["consentVersion"])
	}
	if m["consentText"] != "I agree to the waiver." {
		t.Fatalf("expected consentText, got %v", m["consentText"])
	}
	// The public projection must NOT leak the space or creator.
	for _, forbidden := range []string{"spaceID", "createdBy"} {
		if _, present := m[forbidden]; present {
			t.Fatalf("public club response must not contain %q, got keys %v", forbidden, m)
		}
	}
}

// --- 5. getClubPublic unknown ---

func TestGetClubPublic_Unknown404(t *testing.T) {
	const host, space = "hostA", "spaceA"
	clk := &fixedClock{t: testTime(t)}
	srv, _, _ := newTestServer(t, map[string]bool{host + "@" + space: true}, clk)

	resp := doReq(t, http.MethodGet, srv.URL+"/v0/api4kidsclub/clubs/nope", "", nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", resp.StatusCode)
	}
	closeResponseBody(t, resp)
}

// --- 6. createRegistration happy path + roster retrieval ---

func TestCreateRegistration_ThenRoster(t *testing.T) {
	const host, parent, space = "hostA", "parentP", "spaceA"
	clk := &fixedClock{t: testTime(t)}
	srv, _, _ := newTestServer(t, map[string]bool{host + "@" + space: true}, clk)
	clubID := createClubDirect(t, srv.URL, space, host)

	resp := doReq(t, http.MethodPost, srv.URL+"/v0/api4kidsclub/clubs/"+clubID+"/registrations", parent, validRegistrationBody())
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201, got %d", resp.StatusCode)
	}
	body := decodeJSON(t, resp)
	regID, _ := body["id"].(string)
	if regID == "" {
		t.Fatalf("expected non-empty registration id, got %#v", body)
	}

	roster := doReq(t, http.MethodGet, srv.URL+"/v0/api4kidsclub/spaces/"+space+"/clubs/"+clubID+"/registrations", host, nil)
	if roster.StatusCode != http.StatusOK {
		t.Fatalf("roster: expected 200, got %d", roster.StatusCode)
	}
	var entries []dto4kidsclub.RosterEntry
	if err := json.NewDecoder(roster.Body).Decode(&entries); err != nil {
		t.Fatalf("decode roster: %v", err)
	}
	closeResponseBody(t, roster)
	if len(entries) != 1 {
		t.Fatalf("expected 1 roster entry, got %d", len(entries))
	}
	if entries[0].ID != regID {
		t.Fatalf("expected roster entry id %s, got %s", regID, entries[0].ID)
	}
	if entries[0].Consent.Version != "v1" || entries[0].Consent.ByUID != parent {
		t.Fatalf("expected consent stamped with v1/%s, got %+v", parent, entries[0].Consent)
	}
	if !entries[0].Consent.AcceptedAt.Equal(clk.t) {
		t.Fatalf("expected consent acceptedAt %v, got %v", clk.t, entries[0].Consent.AcceptedAt)
	}
}

// --- 7. createRegistration auth/validation/conflict ---

func TestCreateRegistration_RejectsUnauthenticated(t *testing.T) {
	const host, space = "hostA", "spaceA"
	clk := &fixedClock{t: testTime(t)}
	srv, _, _ := newTestServer(t, map[string]bool{host + "@" + space: true}, clk)
	clubID := createClubDirect(t, srv.URL, space, host)

	resp := doReq(t, http.MethodPost, srv.URL+"/v0/api4kidsclub/clubs/"+clubID+"/registrations", "", validRegistrationBody())
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", resp.StatusCode)
	}
	closeResponseBody(t, resp)
}

func TestCreateRegistration_UnknownClub404(t *testing.T) {
	const parent = "parentP"
	clk := &fixedClock{t: testTime(t)}
	srv, _, _ := newTestServer(t, map[string]bool{}, clk)

	resp := doReq(t, http.MethodPost, srv.URL+"/v0/api4kidsclub/clubs/nope/registrations", parent, validRegistrationBody())
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", resp.StatusCode)
	}
	closeResponseBody(t, resp)
}

func TestCreateRegistration_ConsentVersionMismatch409(t *testing.T) {
	const host, parent, space = "hostA", "parentP", "spaceA"
	clk := &fixedClock{t: testTime(t)}
	srv, _, _ := newTestServer(t, map[string]bool{host + "@" + space: true}, clk)
	clubID := createClubDirect(t, srv.URL, space, host)

	body := validRegistrationBody()
	body.AcceptedConsentVersion = "v0"
	resp := doReq(t, http.MethodPost, srv.URL+"/v0/api4kidsclub/clubs/"+clubID+"/registrations", parent, body)
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409, got %d", resp.StatusCode)
	}
	closeResponseBody(t, resp)
}

func TestCreateRegistration_RejectsInvalidChildren(t *testing.T) {
	const host, parent, space = "hostA", "parentP", "spaceA"
	clk := &fixedClock{t: testTime(t)}
	srv, _, _ := newTestServer(t, map[string]bool{host + "@" + space: true}, clk)
	clubID := createClubDirect(t, srv.URL, space, host)
	url := srv.URL + "/v0/api4kidsclub/clubs/" + clubID + "/registrations"

	noChildren := validRegistrationBody()
	noChildren.Children = nil

	tooManyChildren := validRegistrationBody()
	tooManyChildren.Children = make([]dto4kidsclub.Child, 7)
	for i := range tooManyChildren.Children {
		tooManyChildren.Children[i] = dto4kidsclub.Child{Name: "Kid", BirthYear: 2018}
	}

	emptyName := validRegistrationBody()
	emptyName.Children = []dto4kidsclub.Child{{Name: "", BirthYear: 2018}}

	badBirthYearOld := validRegistrationBody()
	badBirthYearOld.Children = []dto4kidsclub.Child{{Name: "Old", BirthYear: 2004}}

	badBirthYearFuture := validRegistrationBody()
	badBirthYearFuture.Children = []dto4kidsclub.Child{{Name: "Future", BirthYear: 2027}}

	missingEmergencyName := validRegistrationBody()
	missingEmergencyName.EmergencyContactName = ""

	missingEmergencyPhone := validRegistrationBody()
	missingEmergencyPhone.EmergencyContactPhone = ""

	cases := map[string]dto4kidsclub.RegistrationRequest{
		"zero children":           noChildren,
		"too many children":       tooManyChildren,
		"empty child name":        emptyName,
		"birthYear too old":       badBirthYearOld,
		"birthYear in the future": badBirthYearFuture,
		"missing emergency name":  missingEmergencyName,
		"missing emergency phone": missingEmergencyPhone,
	}
	for name, body := range cases {
		t.Run(name, func(t *testing.T) {
			resp := doReq(t, http.MethodPost, url, parent, body)
			if resp.StatusCode != http.StatusBadRequest {
				t.Fatalf("%s: expected 400, got %d", name, resp.StatusCode)
			}
			closeResponseBody(t, resp)
		})
	}
}

func TestCreateRegistration_RejectsInvalidJSON(t *testing.T) {
	const host, parent, space = "hostA", "parentP", "spaceA"
	clk := &fixedClock{t: testTime(t)}
	srv, _, _ := newTestServer(t, map[string]bool{host + "@" + space: true}, clk)
	clubID := createClubDirect(t, srv.URL, space, host)

	resp := postRaw(t, http.MethodPost, srv.URL+"/v0/api4kidsclub/clubs/"+clubID+"/registrations", parent, "{not json")
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", resp.StatusCode)
	}
	closeResponseBody(t, resp)
}

// --- 8. listRegistrations (roster) auth gates + ordering ---

func TestListRegistrations_MemberSeesNewestFirst(t *testing.T) {
	const host, parent, space = "hostA", "parentP", "spaceA"
	clk := &fixedClock{t: testTime(t)}
	srv, _, _ := newTestServer(t, map[string]bool{host + "@" + space: true}, clk)
	clubID := createClubDirect(t, srv.URL, space, host)

	first := doReq(t, http.MethodPost, srv.URL+"/v0/api4kidsclub/clubs/"+clubID+"/registrations", parent, validRegistrationBody())
	firstBody := decodeJSON(t, first)
	firstID, _ := firstBody["id"].(string)

	clk.t = clk.t.Add(time.Hour)
	secondReq := validRegistrationBody()
	secondReq.Children[0].Name = "Charlie"
	second := doReq(t, http.MethodPost, srv.URL+"/v0/api4kidsclub/clubs/"+clubID+"/registrations", parent, secondReq)
	secondBody := decodeJSON(t, second)
	secondID, _ := secondBody["id"].(string)

	resp := doReq(t, http.MethodGet, srv.URL+"/v0/api4kidsclub/spaces/"+space+"/clubs/"+clubID+"/registrations", host, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200, got %d", resp.StatusCode)
	}
	var entries []dto4kidsclub.RosterEntry
	if err := json.NewDecoder(resp.Body).Decode(&entries); err != nil {
		t.Fatalf("decode: %v", err)
	}
	closeResponseBody(t, resp)
	if len(entries) != 2 {
		t.Fatalf("expected 2 entries, got %d", len(entries))
	}
	if entries[0].ID != secondID || entries[1].ID != firstID {
		t.Fatalf("expected newest-first order [%s,%s], got [%s,%s]", secondID, firstID, entries[0].ID, entries[1].ID)
	}
}

func TestListRegistrations_AuthGates(t *testing.T) {
	const host, stranger, space = "hostA", "stranger", "spaceA"
	clk := &fixedClock{t: testTime(t)}
	srv, _, _ := newTestServer(t, map[string]bool{host + "@" + space: true}, clk)
	clubID := createClubDirect(t, srv.URL, space, host)
	url := srv.URL + "/v0/api4kidsclub/spaces/" + space + "/clubs/" + clubID + "/registrations"

	if r := doReq(t, http.MethodGet, url, "", nil); r.StatusCode != http.StatusUnauthorized {
		closeResponseBody(t, r)
		t.Fatalf("no bearer: expected 401, got %d", r.StatusCode)
	}
	if r := doReq(t, http.MethodGet, url, stranger, nil); r.StatusCode != http.StatusForbidden {
		closeResponseBody(t, r)
		t.Fatalf("non-member: expected 403, got %d", r.StatusCode)
	}
}

// TestListRegistrations_CrossSpaceClub404 proves that a member of spaceA
// cannot read spaceB's club roster by requesting spaceA's path with spaceB's
// clubID: the club must be owned by the path's spaceID, not just any space
// the caller happens to belong to.
func TestListRegistrations_CrossSpaceClub404(t *testing.T) {
	const hostA, spaceA, hostB, spaceB, parent = "hostA", "spaceA", "hostB", "spaceB", "parentP"
	clk := &fixedClock{t: testTime(t)}
	srv, _, _ := newTestServer(t, map[string]bool{
		hostA + "@" + spaceA: true,
		hostB + "@" + spaceB: true,
	}, clk)
	clubB := createClubDirect(t, srv.URL, spaceB, hostB)

	regResp := doReq(t, http.MethodPost, srv.URL+"/v0/api4kidsclub/clubs/"+clubB+"/registrations", parent, validRegistrationBody())
	if regResp.StatusCode != http.StatusCreated {
		t.Fatalf("seed registration: expected 201, got %d", regResp.StatusCode)
	}
	closeResponseBody(t, regResp)

	url := srv.URL + "/v0/api4kidsclub/spaces/" + spaceA + "/clubs/" + clubB + "/registrations"
	resp := doReq(t, http.MethodGet, url, hostA, nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("cross-space club: expected 404, got %d", resp.StatusCode)
	}
	raw := decodeRawJSON(t, resp)
	if bytes.Contains(raw, []byte("EmergencyContact")) || bytes.Contains(raw, []byte("Bob Parent")) {
		t.Fatalf("cross-space club: response must not leak roster data, got %q", raw)
	}
}

// --- NewHandler nil defaults (Task 6 wires nil for now/newID) ---

func TestNewHandler_NilNowAndIDGenUseDefaults(t *testing.T) {
	const host, space = "hostA", "spaceA"
	db := sneatcoretesting.NewMemoryDB()
	clubs := NewDalgoClubStore(db)
	h := NewHandler(clubs, NewDalgoRegistrationStore(db),
		fakeMembership{members: map[string]bool{host + "@" + space: true}}, fakeIdentity{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)

	before := time.Now().UTC()
	clubID := createClubDirect(t, srv.URL, space, host)
	// Default id gen is 12 random bytes hex-encoded.
	if len(clubID) != 24 {
		t.Fatalf("expected 24-char random hex id, got %q", clubID)
	}

	// Default clock is the wall clock: the created club's CreatedAt must be sane.
	club, err := clubs.Get(context.Background(), space, clubID)
	if err != nil {
		t.Fatalf("get club: %v", err)
	}
	if club.CreatedAt.Before(before.Add(-time.Minute)) || club.CreatedAt.After(time.Now().UTC().Add(time.Minute)) {
		t.Fatalf("default clock produced implausible CreatedAt %v", club.CreatedAt)
	}
}

func TestListRegistrations_EmptyRosterIsEmptyArray(t *testing.T) {
	const host, space = "hostA", "spaceA"
	clk := &fixedClock{t: testTime(t)}
	srv, _, _ := newTestServer(t, map[string]bool{host + "@" + space: true}, clk)
	clubID := createClubDirect(t, srv.URL, space, host)

	resp := doReq(t, http.MethodGet, srv.URL+"/v0/api4kidsclub/spaces/"+space+"/clubs/"+clubID+"/registrations", host, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200, got %d", resp.StatusCode)
	}
	raw := decodeRawJSON(t, resp)
	if string(raw) != "[]\n" && string(raw) != "[]" {
		t.Fatalf("expected empty JSON array, got %q", raw)
	}
}

func TestCreateClub_StoreError(t *testing.T) {
	const host, space = "hostA", "spaceA"
	clk := &fixedClock{t: testTime(t)}
	clubs := mockClubStore{
		create: func(ctx context.Context, c Club) error {
			return errors.New("db error")
		},
	}
	h := NewHandler(clubs, mockRegistrationStore{}, fakeMembership{members: map[string]bool{host + "@" + space: true}}, fakeIdentity{}, clk.now, newSeqIDGen())
	mux := http.NewServeMux()
	h.Register(mux)
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)

	resp := doReq(t, http.MethodPost, srv.URL+"/v0/api4kidsclub/spaces/"+space+"/clubs", host, dto4kidsclub.CreateClubRequest{
		Title: "T", Venue: "hotel", ConsentText: "I agree",
	})
	if resp.StatusCode != http.StatusInternalServerError {
		t.Fatalf("expected 500, got %d", resp.StatusCode)
	}
}

func TestGetClubPublic_StoreError(t *testing.T) {
	clk := &fixedClock{t: testTime(t)}
	clubs := mockClubStore{
		resolvePublic: func(ctx context.Context, clubID string) (Club, error) {
			return Club{}, errors.New("db error")
		},
	}
	h := NewHandler(clubs, mockRegistrationStore{}, fakeMembership{}, fakeIdentity{}, clk.now, newSeqIDGen())
	mux := http.NewServeMux()
	h.Register(mux)
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)

	resp := doReq(t, http.MethodGet, srv.URL+"/v0/api4kidsclub/clubs/c1", "", nil)
	if resp.StatusCode != http.StatusInternalServerError {
		t.Fatalf("expected 500, got %d", resp.StatusCode)
	}
}

func TestCreateRegistration_ClubStoreError(t *testing.T) {
	clk := &fixedClock{t: testTime(t)}
	clubs := mockClubStore{
		resolvePublic: func(ctx context.Context, clubID string) (Club, error) {
			return Club{}, errors.New("db error")
		},
	}
	h := NewHandler(clubs, mockRegistrationStore{}, fakeMembership{}, fakeIdentity{}, clk.now, newSeqIDGen())
	mux := http.NewServeMux()
	h.Register(mux)
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)

	resp := doReq(t, http.MethodPost, srv.URL+"/v0/api4kidsclub/clubs/c1/registrations", "user1", validRegistrationBody())
	if resp.StatusCode != http.StatusInternalServerError {
		t.Fatalf("expected 500, got %d", resp.StatusCode)
	}
}

func TestCreateRegistration_RegStoreError(t *testing.T) {
	clk := &fixedClock{t: testTime(t)}
	clubs := mockClubStore{
		resolvePublic: func(ctx context.Context, clubID string) (Club, error) {
			return Club{ID: "c1", SpaceID: "s1", ConsentVersion: "v1"}, nil
		},
	}
	regs := mockRegistrationStore{
		create: func(ctx context.Context, r Registration) error {
			return errors.New("db error")
		},
	}
	h := NewHandler(clubs, regs, fakeMembership{}, fakeIdentity{}, clk.now, newSeqIDGen())
	mux := http.NewServeMux()
	h.Register(mux)
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)

	resp := doReq(t, http.MethodPost, srv.URL+"/v0/api4kidsclub/clubs/c1/registrations", "user1", validRegistrationBody())
	if resp.StatusCode != http.StatusInternalServerError {
		t.Fatalf("expected 500, got %d", resp.StatusCode)
	}
}

func TestListRegistrations_Errors(t *testing.T) {
	const host, space = "hostA", "spaceA"
	clk := &fixedClock{t: testTime(t)}

	// 1. ClubStore.Get error (non-not-found)
	clubsErr := mockClubStore{
		get: func(ctx context.Context, spaceID, clubID string) (Club, error) {
			return Club{}, errors.New("db error")
		},
	}
	h1 := NewHandler(clubsErr, mockRegistrationStore{}, fakeMembership{members: map[string]bool{host + "@" + space: true}}, fakeIdentity{}, clk.now, newSeqIDGen())
	mux1 := http.NewServeMux()
	h1.Register(mux1)
	srv1 := httptest.NewServer(mux1)
	t.Cleanup(srv1.Close)

	resp1 := doReq(t, http.MethodGet, srv1.URL+"/v0/api4kidsclub/spaces/"+space+"/clubs/c1/registrations", host, nil)
	if resp1.StatusCode != http.StatusInternalServerError {
		t.Fatalf("expected 500 on club get error, got %d", resp1.StatusCode)
	}

	// 2. Club.SpaceID mismatch
	clubsMismatch := mockClubStore{
		get: func(ctx context.Context, spaceID, clubID string) (Club, error) {
			return Club{ID: "c1", SpaceID: "otherSpace"}, nil
		},
	}
	h2 := NewHandler(clubsMismatch, mockRegistrationStore{}, fakeMembership{members: map[string]bool{host + "@" + space: true}}, fakeIdentity{}, clk.now, newSeqIDGen())
	mux2 := http.NewServeMux()
	h2.Register(mux2)
	srv2 := httptest.NewServer(mux2)
	t.Cleanup(srv2.Close)

	resp2 := doReq(t, http.MethodGet, srv2.URL+"/v0/api4kidsclub/spaces/"+space+"/clubs/c1/registrations", host, nil)
	if resp2.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404 on space mismatch, got %d", resp2.StatusCode)
	}

	// 3. RegStore.ListByClub error
	clubsOK := mockClubStore{
		get: func(ctx context.Context, spaceID, clubID string) (Club, error) {
			return Club{ID: "c1", SpaceID: space}, nil
		},
	}
	regsErr := mockRegistrationStore{
		listByClub: func(ctx context.Context, spaceID, clubID string) ([]Registration, error) {
			return nil, errors.New("list failed")
		},
	}
	h3 := NewHandler(clubsOK, regsErr, fakeMembership{members: map[string]bool{host + "@" + space: true}}, fakeIdentity{}, clk.now, newSeqIDGen())
	mux3 := http.NewServeMux()
	h3.Register(mux3)
	srv3 := httptest.NewServer(mux3)
	t.Cleanup(srv3.Close)

	resp3 := doReq(t, http.MethodGet, srv3.URL+"/v0/api4kidsclub/spaces/"+space+"/clubs/c1/registrations", host, nil)
	if resp3.StatusCode != http.StatusInternalServerError {
		t.Fatalf("expected 500 on list error, got %d", resp3.StatusCode)
	}

	// 4. Membership.IsMember error in requireMember
	h4 := NewHandler(clubsOK, mockRegistrationStore{}, fakeMembershipWithError{err: errors.New("member check failed")}, fakeIdentity{}, clk.now, newSeqIDGen())
	mux4 := http.NewServeMux()
	h4.Register(mux4)
	srv4 := httptest.NewServer(mux4)
	t.Cleanup(srv4.Close)

	resp4 := doReq(t, http.MethodGet, srv4.URL+"/v0/api4kidsclub/spaces/"+space+"/clubs/c1/registrations", host, nil)
	if resp4.StatusCode != http.StatusInternalServerError {
		t.Fatalf("expected 500 on membership error, got %d", resp4.StatusCode)
	}
}
