package httpapi

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/google/uuid"

	"hrassistant/api/internal/users"
)

func TestRequireRoleAllowsCorrectRole(t *testing.T) {
	handler := requireRole(users.RoleEmployer)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r = r.WithContext(withPrincipal(r.Context(), profile))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 for employer role, got %d", w.Code)
	}
}

func TestRequireRoleRejectsWrongRole(t *testing.T) {
	handler := requireRole(users.RoleEmployer)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleCandidate},
	}
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r = r.WithContext(withPrincipal(r.Context(), profile))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for candidate accessing employer route, got %d", w.Code)
	}
}

func TestRequireRoleRejectsMissingPrincipal(t *testing.T) {
	handler := requireRole(users.RoleEmployer)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for missing principal, got %d", w.Code)
	}
}

func TestRequireRoleAllowsAdmin(t *testing.T) {
	handler := requireRole(users.RoleAdmin)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleAdmin},
	}
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r = r.WithContext(withPrincipal(r.Context(), profile))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 for admin role, got %d", w.Code)
	}
}

func TestRequireAdminDelegatesToRequireRole(t *testing.T) {
	handler := requireAdmin(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleAdmin},
	}
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r = r.WithContext(withPrincipal(r.Context(), profile))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 for admin via requireAdmin, got %d", w.Code)
	}
}
func TestRequireRoleAllowsCandidate(t *testing.T) {
	handler := requireRole(users.RoleCandidate)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleCandidate},
	}
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r = r.WithContext(withPrincipal(r.Context(), profile))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 for candidate role, got %d", w.Code)
	}
}

func TestRequireRoleRejectsEmployerFromCandidateRoute(t *testing.T) {
	handler := requireRole(users.RoleCandidate)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r = r.WithContext(withPrincipal(r.Context(), profile))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for employer accessing candidate route, got %d", w.Code)
	}
}
