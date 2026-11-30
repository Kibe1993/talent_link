package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/google/uuid"

	"hrassistant/api/internal/marketplace"
	"hrassistant/api/internal/users"
)

type mockEntitlementUnlocker struct {
	result marketplace.UnlockResult
	err    error
}

func (m *mockEntitlementUnlocker) Unlock(_ context.Context, _, _ uuid.UUID) (marketplace.UnlockResult, error) {
	return m.result, m.err
}

type mockEntitlementGetter struct {
	ent     marketplace.Entitlement
	entErr  error
	metrics marketplace.UsageMetrics
}

func (m *mockEntitlementGetter) GetActiveForEmployer(_ context.Context, _ uuid.UUID) (marketplace.Entitlement, error) {
	return m.ent, m.entErr
}

func (m *mockEntitlementGetter) GetUsageMetrics(_ context.Context, _ marketplace.Entitlement) marketplace.UsageMetrics {
	return m.metrics
}

type mockUnlockedLister struct {
	contacts []marketplace.UnlockedContact
	err      error
}

func (m *mockUnlockedLister) ListUnlocked(_ context.Context, _ uuid.UUID) ([]marketplace.UnlockedContact, error) {
	return m.contacts, m.err
}

func newEntitlementsTestHandler(u *mockEntitlementUnlocker, g *mockEntitlementGetter, l *mockUnlockedLister, er *mockEmployerResolver) *entitlementsHandler {
	if u == nil {
		u = &mockEntitlementUnlocker{}
	}
	if g == nil {
		g = &mockEntitlementGetter{}
	}
	if l == nil {
		l = &mockUnlockedLister{}
	}
	if er == nil {
		er = &mockEmployerResolver{profile: marketplace.EmployerProfile{ID: uuid.New()}}
	}
	return NewEntitlementsHandler(u, g, l, er)
}

func TestUnlockSuccess(t *testing.T) {
	remaining := int32(3)
	h := newEntitlementsTestHandler(&mockEntitlementUnlocker{
		result: marketplace.UnlockResult{
			CandidateID:      uuid.New(),
			Phone:            "0700123456",
			Email:            "test@example.com",
			UnlockedAt:       time.Now(),
			UnlocksRemaining: &remaining,
		},
	}, nil, nil, nil)
	body, _ := json.Marshal(unlockRequest{CandidateID: uuid.New().String()})
	r := httptest.NewRequest(http.MethodPost, "/v1/entitlements/unlock", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.unlock(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
}

func TestUnlockNoActiveEntitlement(t *testing.T) {
	h := newEntitlementsTestHandler(&mockEntitlementUnlocker{err: marketplace.ErrNoActiveEntitlement}, nil, nil, nil)
	body, _ := json.Marshal(unlockRequest{CandidateID: uuid.New().String()})
	r := httptest.NewRequest(http.MethodPost, "/v1/entitlements/unlock", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.unlock(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403, got %d", w.Code)
	}
}

func TestUnlockLimitReached(t *testing.T) {
	h := newEntitlementsTestHandler(&mockEntitlementUnlocker{err: marketplace.ErrUnlockLimitReached}, nil, nil, nil)
	body, _ := json.Marshal(unlockRequest{CandidateID: uuid.New().String()})
	r := httptest.NewRequest(http.MethodPost, "/v1/entitlements/unlock", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.unlock(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403, got %d", w.Code)
	}
}

func TestUnlockEntitlementExpired(t *testing.T) {
	h := newEntitlementsTestHandler(&mockEntitlementUnlocker{err: marketplace.ErrEntitlementExpired}, nil, nil, nil)
	body, _ := json.Marshal(unlockRequest{CandidateID: uuid.New().String()})
	r := httptest.NewRequest(http.MethodPost, "/v1/entitlements/unlock", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.unlock(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403, got %d", w.Code)
	}
}

func TestUnlockCandidateNotFound(t *testing.T) {
	h := newEntitlementsTestHandler(&mockEntitlementUnlocker{err: marketplace.ErrNotFound}, nil, nil, nil)
	body, _ := json.Marshal(unlockRequest{CandidateID: uuid.New().String()})
	r := httptest.NewRequest(http.MethodPost, "/v1/entitlements/unlock", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.unlock(w, r)
	if w.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", w.Code)
	}
}

func TestUnlockDatabaseError(t *testing.T) {
	h := newEntitlementsTestHandler(&mockEntitlementUnlocker{err: errors.New("db error")}, nil, nil, nil)
	body, _ := json.Marshal(unlockRequest{CandidateID: uuid.New().String()})
	r := httptest.NewRequest(http.MethodPost, "/v1/entitlements/unlock", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.unlock(w, r)
	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503, got %d", w.Code)
	}
}

func TestUnlockInvalidBody(t *testing.T) {
	h := newEntitlementsTestHandler(nil, nil, nil, nil)
	r := httptest.NewRequest(http.MethodPost, "/v1/entitlements/unlock", bytes.NewReader([]byte("not json")))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.unlock(w, r)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", w.Code)
	}
}

func TestUnlockMissingPrincipal(t *testing.T) {
	h := newEntitlementsTestHandler(nil, nil, nil, nil)
	body, _ := json.Marshal(unlockRequest{CandidateID: uuid.New().String()})
	r := httptest.NewRequest(http.MethodPost, "/v1/entitlements/unlock", bytes.NewReader(body))
	w := httptest.NewRecorder()
	h.unlock(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
}

func TestGetActiveSuccess(t *testing.T) {
	remaining := int32(3)
	h := newEntitlementsTestHandler(nil, &mockEntitlementGetter{
		ent: marketplace.Entitlement{
			ID:          uuid.New(),
			Status:      "active",
			UnlocksUsed: 2,
			UnlockLimit: 5,
			ExpiresAt:   time.Now().Add(30 * 24 * time.Hour),
		},
		metrics: marketplace.UsageMetrics{
			UnlocksRemaining: &remaining,
			DaysRemaining:    30,
		},
	}, nil, nil)
	r := httptest.NewRequest(http.MethodGet, "/v1/entitlements/active", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.getActive(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
}

func TestGetActiveNoEntitlement(t *testing.T) {
	h := newEntitlementsTestHandler(nil, &mockEntitlementGetter{entErr: marketplace.ErrNoActiveEntitlement}, nil, nil)
	r := httptest.NewRequest(http.MethodGet, "/v1/entitlements/active", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.getActive(w, r)
	if w.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", w.Code)
	}
}

func TestGetActiveMissingPrincipal(t *testing.T) {
	h := newEntitlementsTestHandler(nil, nil, nil, nil)
	r := httptest.NewRequest(http.MethodGet, "/v1/entitlements/active", nil)
	w := httptest.NewRecorder()
	h.getActive(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
}

func TestListUnlockedSuccess(t *testing.T) {
	h := newEntitlementsTestHandler(nil, nil, &mockUnlockedLister{
		contacts: []marketplace.UnlockedContact{
			{ID: uuid.New(), CandidateID: uuid.New(), Name: "Jane", Headline: "Dev", Phone: "0700", Email: "j@x.com", UnlockedAt: time.Now()},
		},
	}, nil)
	r := httptest.NewRequest(http.MethodGet, "/v1/entitlements/unlocked", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.listUnlocked(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp unlockedListResponse
	if err := json.NewDecoder(w.Body).Decode(&resp); err != nil {
		t.Fatalf("failed to decode: %v", err)
	}
	if len(resp.Contacts) != 1 {
		t.Fatalf("expected 1 contact, got %d", len(resp.Contacts))
	}
}

func TestListUnlockedEmpty(t *testing.T) {
	h := newEntitlementsTestHandler(nil, nil, &mockUnlockedLister{contacts: []marketplace.UnlockedContact{}}, nil)
	r := httptest.NewRequest(http.MethodGet, "/v1/entitlements/unlocked", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.listUnlocked(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
}

func TestListUnlockedDatabaseError(t *testing.T) {
	h := newEntitlementsTestHandler(nil, nil, &mockUnlockedLister{err: errors.New("db error")}, nil)
	r := httptest.NewRequest(http.MethodGet, "/v1/entitlements/unlocked", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.listUnlocked(w, r)
	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503, got %d", w.Code)
	}
}

func TestListUnlockedMissingPrincipal(t *testing.T) {
	h := newEntitlementsTestHandler(nil, nil, nil, nil)
	r := httptest.NewRequest(http.MethodGet, "/v1/entitlements/unlocked", nil)
	w := httptest.NewRecorder()
	h.listUnlocked(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
}

var _ = users.RoleEmployer
