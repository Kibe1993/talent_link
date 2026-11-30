package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"hrassistant/api/internal/marketplace"
)

type mockPackageLister struct {
	packages []marketplace.Package
	err      error
}

func (m *mockPackageLister) List(_ context.Context) ([]marketplace.Package, error) {
	return m.packages, m.err
}

func TestPackagesHandlerListReturns200(t *testing.T) {
	svc := &mockPackageLister{
		packages: []marketplace.Package{
			{Name: "Bronze", Tier: "bronze", PriceCents: 100000},
			{Name: "Silver", Tier: "silver", PriceCents: 250000},
			{Name: "Gold", Tier: "gold", PriceCents: 500000},
		},
	}
	handler := newPackagesHandler(svc)
	r := httptest.NewRequest(http.MethodGet, "/v1/packages", nil)
	w := httptest.NewRecorder()
	handler.list(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp packagesResponse
	if err := json.NewDecoder(w.Body).Decode(&resp); err != nil {
		t.Fatalf("failed to decode response: %v", err)
	}
	if len(resp.Packages) != 3 {
		t.Fatalf("expected 3 packages, got %d", len(resp.Packages))
	}
}

func TestPackagesHandlerListEmptyReturns200(t *testing.T) {
	svc := &mockPackageLister{packages: []marketplace.Package{}}
	handler := newPackagesHandler(svc)
	r := httptest.NewRequest(http.MethodGet, "/v1/packages", nil)
	w := httptest.NewRecorder()
	handler.list(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp packagesResponse
	if err := json.NewDecoder(w.Body).Decode(&resp); err != nil {
		t.Fatalf("failed to decode response: %v", err)
	}
	if len(resp.Packages) != 0 {
		t.Fatalf("expected 0 packages, got %d", len(resp.Packages))
	}
}

func TestPackagesHandlerListDatabaseErrorReturns503(t *testing.T) {
	svc := &mockPackageLister{err: errors.New("connection refused")}
	handler := newPackagesHandler(svc)
	r := httptest.NewRequest(http.MethodGet, "/v1/packages", nil)
	w := httptest.NewRecorder()
	handler.list(w, r)
	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503, got %d", w.Code)
	}
}
