package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/google/uuid"

	"hrassistant/api/internal/users"
)

type mockAdminAssigner struct {
	user users.User
	err  error
}

func (m *mockAdminAssigner) AssignAdminRole(_ context.Context, clerkUserID string, email *string) (users.User, error) {
	if m.err != nil {
		return users.User{}, m.err
	}
	return users.User{ID: m.user.ID, ClerkUserID: clerkUserID, Email: email, Status: users.StatusActive}, nil
}

func adminPrincipal() users.Profile {
	return users.Profile{
		User:  users.User{ID: uuid.New(), ClerkUserID: "admin_1", Status: users.StatusActive},
		Roles: []string{users.RoleAdmin},
	}
}

func TestAdminProvisionAllowsAdmin(t *testing.T) {
	assigner := &mockAdminAssigner{user: users.User{ID: uuid.New()}}
	handler := requireAdmin(newAdminProvisionHandler(assigner, nil))

	body := []byte(`{"clerkUserId":"user_new","email":"new@example.com"}`)
	r := httptest.NewRequest(http.MethodPost, "/v1/admin/admins", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), adminPrincipal()))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)

	if w.Code != http.StatusCreated {
		t.Fatalf("expected 201, got %d body=%s", w.Code, w.Body.String())
	}
	var resp adminProvisionResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatal(err)
	}
	if resp.ClerkUserID != "user_new" {
		t.Fatalf("clerkUserId = %s", resp.ClerkUserID)
	}
	if len(resp.Roles) != 1 || resp.Roles[0] != users.RoleAdmin {
		t.Fatalf("roles = %v", resp.Roles)
	}
}

func TestAdminProvisionRejectsCandidate(t *testing.T) {
	assigner := &mockAdminAssigner{user: users.User{ID: uuid.New()}}
	handler := requireAdmin(newAdminProvisionHandler(assigner, nil))

	body := []byte(`{"clerkUserId":"user_new"}`)
	r := httptest.NewRequest(http.MethodPost, "/v1/admin/admins", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), candidatePrincipal()))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)

	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for candidate, got %d", w.Code)
	}
}

func TestAdminProvisionRejectsEmployer(t *testing.T) {
	assigner := &mockAdminAssigner{user: users.User{ID: uuid.New()}}
	handler := requireAdmin(newAdminProvisionHandler(assigner, nil))

	body := []byte(`{"clerkUserId":"user_new"}`)
	r := httptest.NewRequest(http.MethodPost, "/v1/admin/admins", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)

	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for employer, got %d", w.Code)
	}
}

func TestAdminProvisionRejectsMissingPrincipal(t *testing.T) {
	assigner := &mockAdminAssigner{user: users.User{ID: uuid.New()}}
	handler := requireAdmin(newAdminProvisionHandler(assigner, nil))

	body := []byte(`{"clerkUserId":"user_new"}`)
	r := httptest.NewRequest(http.MethodPost, "/v1/admin/admins", bytes.NewReader(body))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)

	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for missing principal, got %d", w.Code)
	}
}

func TestAdminProvisionRejectsEmptyClerkUserID(t *testing.T) {
	assigner := &mockAdminAssigner{user: users.User{ID: uuid.New()}}
	handler := requireAdmin(newAdminProvisionHandler(assigner, nil))

	body := []byte(`{"clerkUserId":""}`)
	r := httptest.NewRequest(http.MethodPost, "/v1/admin/admins", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), adminPrincipal()))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)

	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for empty clerkUserId, got %d", w.Code)
	}
	assertCode(t, w, "invalid_request")
}

func TestAdminProvisionRejectsMalformedJSON(t *testing.T) {
	assigner := &mockAdminAssigner{user: users.User{ID: uuid.New()}}
	handler := requireAdmin(newAdminProvisionHandler(assigner, nil))

	body := []byte(`{not valid json`)
	r := httptest.NewRequest(http.MethodPost, "/v1/admin/admins", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), adminPrincipal()))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)

	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for malformed JSON, got %d", w.Code)
	}
	assertCode(t, w, "invalid_request")
}
