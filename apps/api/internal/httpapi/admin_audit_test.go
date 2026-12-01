package httpapi

import (
	"bytes"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/google/uuid"

	"hrassistant/api/internal/users"
)

func captureSlog(t *testing.T) *bytes.Buffer {
	t.Helper()
	buf := &bytes.Buffer{}
	prev := slog.Default()
	logger := slog.New(slog.NewJSONHandler(buf, nil))
	slog.SetDefault(logger)
	t.Cleanup(func() { slog.SetDefault(prev) })
	return buf
}

func TestAuditLogAdminAccessGranted(t *testing.T) {
	buf := captureSlog(t)

	handler := requireAdmin(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	profile := adminPrincipal()
	r := httptest.NewRequest(http.MethodGet, "/v1/admin/ping", nil)
	r = r.WithContext(withPrincipal(r.Context(), profile))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	output := buf.String()
	if !strings.Contains(output, "auth.admin.access.granted") {
		t.Fatalf("expected auth.admin.access.granted in log, got: %s", output)
	}
	if !strings.Contains(output, profile.User.ClerkUserID) {
		t.Fatalf("expected clerk_user_id %s in log, got: %s", profile.User.ClerkUserID, output)
	}
}

func TestAuditLogAdminAccessDeniedMissingRole(t *testing.T) {
	buf := captureSlog(t)

	handler := requireAdmin(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	profile := candidatePrincipal()
	r := httptest.NewRequest(http.MethodGet, "/v1/admin/ping", nil)
	r = r.WithContext(withPrincipal(r.Context(), profile))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)

	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403, got %d", w.Code)
	}
	output := buf.String()
	if !strings.Contains(output, "auth.admin.access.denied") {
		t.Fatalf("expected auth.admin.access.denied in log, got: %s", output)
	}
	if !strings.Contains(output, "missing_role") {
		t.Fatalf("expected reason=missing_role in log, got: %s", output)
	}
}

func TestAuditLogAdminAccessDeniedNoPrincipal(t *testing.T) {
	buf := captureSlog(t)

	handler := requireAdmin(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	r := httptest.NewRequest(http.MethodGet, "/v1/admin/ping", nil)
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)

	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
	output := buf.String()
	if !strings.Contains(output, "auth.admin.access.denied") {
		t.Fatalf("expected auth.admin.access.denied in log, got: %s", output)
	}
	if !strings.Contains(output, "no_principal") {
		t.Fatalf("expected reason=no_principal in log, got: %s", output)
	}
}

func TestAuditLogAdminProvisioningGranted(t *testing.T) {
	buf := captureSlog(t)

	assigner := &mockAdminAssigner{user: users.User{ID: uuid.New()}}
	handler := requireAdmin(newAdminProvisionHandler(assigner, nil))

	body := []byte(`{"clerkUserId":"user_new"}`)
	r := httptest.NewRequest(http.MethodPost, "/v1/admin/admins", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), adminPrincipal()))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)

	if w.Code != http.StatusCreated {
		t.Fatalf("expected 201, got %d", w.Code)
	}
	output := buf.String()
	if !strings.Contains(output, "auth.admin.provisioning.granted") {
		t.Fatalf("expected auth.admin.provisioning.granted in log, got: %s", output)
	}
	if !strings.Contains(output, "user_new") {
		t.Fatalf("expected target_clerk_user_id user_new in log, got: %s", output)
	}
}
