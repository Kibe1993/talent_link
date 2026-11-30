package httpapi

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/google/uuid"

	"hrassistant/api/internal/marketplace"
	"hrassistant/api/internal/users"
)

func TestCandidateCannotAccessEmployerDashboard(t *testing.T) {
	h := NewEmployersHandler(
		&mockEmployerDashboardGetter{},
		&mockEmployerAnalyticsGetter{},
		&mockEmployerTrendsGetter{},
	)
	handler := requireRole(users.RoleEmployer)(http.HandlerFunc(h.getDashboard))
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleCandidate},
	}
	r := httptest.NewRequest(http.MethodGet, "/v1/employers/dashboard", nil)
	r = r.WithContext(withPrincipal(r.Context(), profile))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for candidate accessing employer dashboard, got %d", w.Code)
	}
}

func TestEmployerCannotAccessCandidateDashboard(t *testing.T) {
	h := NewCandidatesHandler(
		&mockCandidateProfileGetter{},
		&mockCandidateDashboardGetter{},
		&mockProfileViewRecorder{},
	)
	handler := requireRole(users.RoleCandidate)(http.HandlerFunc(h.getDashboard))
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
	r := httptest.NewRequest(http.MethodGet, "/v1/candidates/dashboard", nil)
	r = r.WithContext(withPrincipal(r.Context(), profile))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for employer accessing candidate dashboard, got %d", w.Code)
	}
}

func TestUnauthenticatedCannotAccessDashboard(t *testing.T) {
	h := NewEmployersHandler(
		&mockEmployerDashboardGetter{},
		&mockEmployerAnalyticsGetter{},
		&mockEmployerTrendsGetter{},
	)
	handler := requireRole(users.RoleEmployer)(http.HandlerFunc(h.getDashboard))
	r := httptest.NewRequest(http.MethodGet, "/v1/employers/dashboard", nil)
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for unauthenticated, got %d", w.Code)
	}
}

func TestEmployerCannotSendCandidateMessage(t *testing.T) {
	h := newMessagesTestHandler(&mockMessageSender{err: marketplace.ErrCandidateNotUnlocked}, nil, nil, nil, nil, nil)
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
	body := []byte(`{"candidateId":"` + uuid.New().String() + `","subject":"Hi","body":"Test"}`)
	r := httptest.NewRequest(http.MethodPost, "/v1/messages", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), profile))
	w := httptest.NewRecorder()
	h.send(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for messaging non-unlocked candidate, got %d", w.Code)
	}
}
