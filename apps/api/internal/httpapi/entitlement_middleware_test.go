package httpapi

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"hrassistant/api/internal/users"
)

type mockEntitlementChecker struct {
	employerID     uuid.UUID
	employerErr    error
	entitlement    Entitlement
	entitlementErr error
	unlocked       bool
	unlockedErr    error
}

func (m *mockEntitlementChecker) EmployerIDByUserID(_ context.Context, _ uuid.UUID) (uuid.UUID, error) {
	return m.employerID, m.employerErr
}

func (m *mockEntitlementChecker) ActiveEntitlement(_ context.Context, _ uuid.UUID) (Entitlement, error) {
	return m.entitlement, m.entitlementErr
}

func (m *mockEntitlementChecker) ContactUnlocked(_ context.Context, _, _ uuid.UUID) (bool, error) {
	return m.unlocked, m.unlockedErr
}

func newEntitlementRequest(candidateID uuid.UUID, profile users.Profile) (*http.Request, *httptest.ResponseRecorder) {
	r := httptest.NewRequest(http.MethodPost, "/v1/messages", nil)
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("candidateId", candidateID.String())
	r = r.WithContext(context.WithValue(r.Context(), chi.RouteCtxKey, rctx))
	r = r.WithContext(withPrincipal(r.Context(), profile))
	return r, httptest.NewRecorder()
}

func entitlementOKHandler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	})
}

func TestRequireEntitlementAllowsValidEmployerWithUnlockedContact(t *testing.T) {
	employerID := uuid.New()
	candidateID := uuid.New()
	checker := &mockEntitlementChecker{
		employerID: employerID,
		entitlement: Entitlement{
			ID:          uuid.New(),
			EmployerID:  employerID,
			UnlockLimit: 5,
			UnlocksUsed: 2,
			ExpiresAt:   time.Now().Add(24 * time.Hour),
		},
		unlocked: true,
	}
	handler := requireEntitlement(checker, "candidateId")(entitlementOKHandler())
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
	r, w := newEntitlementRequest(candidateID, profile)
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 for valid employer with unlocked contact, got %d", w.Code)
	}
}

func TestRequireEntitlementRejectsMissingPrincipal(t *testing.T) {
	checker := &mockEntitlementChecker{}
	handler := requireEntitlement(checker, "candidateId")(entitlementOKHandler())
	r := httptest.NewRequest(http.MethodPost, "/v1/messages", nil)
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("candidateId", uuid.New().String())
	r = r.WithContext(context.WithValue(r.Context(), chi.RouteCtxKey, rctx))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for missing principal, got %d", w.Code)
	}
}

func TestRequireEntitlementRejectsInvalidCandidateID(t *testing.T) {
	checker := &mockEntitlementChecker{}
	handler := requireEntitlement(checker, "candidateId")(entitlementOKHandler())
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
	r := httptest.NewRequest(http.MethodPost, "/v1/messages", nil)
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("candidateId", "not-a-uuid")
	r = r.WithContext(context.WithValue(r.Context(), chi.RouteCtxKey, rctx))
	r = r.WithContext(withPrincipal(r.Context(), profile))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid candidate ID, got %d", w.Code)
	}
}

func TestRequireEntitlementNoActiveEntitlement(t *testing.T) {
	candidateID := uuid.New()
	checker := &mockEntitlementChecker{
		employerID:     uuid.New(),
		entitlementErr: ErrEntitlementNotFound,
	}
	handler := requireEntitlement(checker, "candidateId")(entitlementOKHandler())
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
	r, w := newEntitlementRequest(candidateID, profile)
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for no active entitlement, got %d", w.Code)
	}
}

func TestRequireEntitlementEmployerProfileNotFound(t *testing.T) {
	candidateID := uuid.New()
	checker := &mockEntitlementChecker{
		employerErr: ErrEntitlementNotFound,
	}
	handler := requireEntitlement(checker, "candidateId")(entitlementOKHandler())
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
	r, w := newEntitlementRequest(candidateID, profile)
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for missing employer profile, got %d", w.Code)
	}
}

func TestRequireEntitlementUnlockLimitReached(t *testing.T) {
	employerID := uuid.New()
	candidateID := uuid.New()
	checker := &mockEntitlementChecker{
		employerID: employerID,
		entitlement: Entitlement{
			ID:          uuid.New(),
			EmployerID:  employerID,
			UnlockLimit: 5,
			UnlocksUsed: 5,
			ExpiresAt:   time.Now().Add(24 * time.Hour),
		},
		unlocked: true,
	}
	handler := requireEntitlement(checker, "candidateId")(entitlementOKHandler())
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
	r, w := newEntitlementRequest(candidateID, profile)
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for unlock limit reached, got %d", w.Code)
	}
}

func TestRequireEntitlementUnlimitedTierNeverHitsLimit(t *testing.T) {
	employerID := uuid.New()
	candidateID := uuid.New()
	checker := &mockEntitlementChecker{
		employerID: employerID,
		entitlement: Entitlement{
			ID:          uuid.New(),
			EmployerID:  employerID,
			UnlockLimit: -1,
			UnlocksUsed: 9999,
			ExpiresAt:   time.Now().Add(24 * time.Hour),
		},
		unlocked: true,
	}
	handler := requireEntitlement(checker, "candidateId")(entitlementOKHandler())
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
	r, w := newEntitlementRequest(candidateID, profile)
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 for unlimited tier regardless of unlocks_used, got %d", w.Code)
	}
}

func TestRequireEntitlementCandidateNotUnlocked(t *testing.T) {
	employerID := uuid.New()
	candidateID := uuid.New()
	checker := &mockEntitlementChecker{
		employerID: employerID,
		entitlement: Entitlement{
			ID:          uuid.New(),
			EmployerID:  employerID,
			UnlockLimit: 5,
			UnlocksUsed: 1,
			ExpiresAt:   time.Now().Add(24 * time.Hour),
		},
		unlocked: false,
	}
	handler := requireEntitlement(checker, "candidateId")(entitlementOKHandler())
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
	r, w := newEntitlementRequest(candidateID, profile)
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for candidate not unlocked, got %d", w.Code)
	}
}

func TestRequireEntitlementFailsClosedOnDatabaseError(t *testing.T) {
	candidateID := uuid.New()
	checker := &mockEntitlementChecker{
		employerErr: errors.New("connection refused"),
	}
	handler := requireEntitlement(checker, "candidateId")(entitlementOKHandler())
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
	r, w := newEntitlementRequest(candidateID, profile)
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503 for database error, got %d", w.Code)
	}
}

func TestRequireEntitlementFailsClosedOnEntitlementLookupError(t *testing.T) {
	candidateID := uuid.New()
	checker := &mockEntitlementChecker{
		employerID:     uuid.New(),
		entitlementErr: errors.New("connection refused"),
	}
	handler := requireEntitlement(checker, "candidateId")(entitlementOKHandler())
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
	r, w := newEntitlementRequest(candidateID, profile)
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503 for entitlement lookup error, got %d", w.Code)
	}
}

func TestRequireEntitlementFailsClosedOnUnlockCheckError(t *testing.T) {
	employerID := uuid.New()
	candidateID := uuid.New()
	checker := &mockEntitlementChecker{
		employerID: employerID,
		entitlement: Entitlement{
			ID:          uuid.New(),
			EmployerID:  employerID,
			UnlockLimit: 5,
			UnlocksUsed: 1,
			ExpiresAt:   time.Now().Add(24 * time.Hour),
		},
		unlockedErr: errors.New("connection refused"),
	}
	handler := requireEntitlement(checker, "candidateId")(entitlementOKHandler())
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
	r, w := newEntitlementRequest(candidateID, profile)
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503 for unlock check error, got %d", w.Code)
	}
}

func TestRequireEntitlementStoresEntitlementInContext(t *testing.T) {
	employerID := uuid.New()
	candidateID := uuid.New()
	ent := Entitlement{
		ID:          uuid.New(),
		EmployerID:  employerID,
		UnlockLimit: 5,
		UnlocksUsed: 2,
		ExpiresAt:   time.Now().Add(24 * time.Hour),
	}
	checker := &mockEntitlementChecker{
		employerID:  employerID,
		entitlement: ent,
		unlocked:    true,
	}
	var retrieved Entitlement
	var got bool
	handler := requireEntitlement(checker, "candidateId")(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		retrieved, got = EntitlementFrom(r.Context())
	}))
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
	r, w := newEntitlementRequest(candidateID, profile)
	handler.ServeHTTP(w, r)
	if !got {
		t.Fatal("expected entitlement to be stored in context")
	}
	if retrieved.ID != ent.ID {
		t.Fatalf("expected entitlement ID %s, got %s", ent.ID, retrieved.ID)
	}
}
