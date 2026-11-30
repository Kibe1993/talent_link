package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/google/uuid"

	"hrassistant/api/internal/marketplace"
)

type mockEmployerDashboardGetter struct {
	agg marketplace.EmployerDashboardAggregate
	err error
}

func (m *mockEmployerDashboardGetter) GetDashboardAggregate(_ context.Context, _ uuid.UUID) (marketplace.EmployerDashboardAggregate, error) {
	return m.agg, m.err
}

type mockEmployerAnalyticsGetter struct {
	agg marketplace.EmployerAnalyticsAggregate
	err error
}

func (m *mockEmployerAnalyticsGetter) GetAnalytics(_ context.Context, _ uuid.UUID) (marketplace.EmployerAnalyticsAggregate, error) {
	return m.agg, m.err
}

type mockEmployerTrendsGetter struct {
	data marketplace.TrendsData
	err  error
}

func (m *mockEmployerTrendsGetter) GetTrends(_ context.Context, _ uuid.UUID, _ string) (marketplace.TrendsData, error) {
	return m.data, m.err
}

func TestEmployersGetDashboardReturnsAggregate(t *testing.T) {
	h := NewEmployersHandler(
		&mockEmployerDashboardGetter{
			agg: marketplace.EmployerDashboardAggregate{
				SavedCandidatesCount:  5,
				UnlockedContactsCount: 3,
				JobListingsCount:      2,
				ActiveEntitlement: &marketplace.ActiveEntitlementSummary{
					Tier:        "bronze",
					UnlocksUsed: 2,
				},
				RecentPayments: []marketplace.PaymentSummary{{ID: "p1", AmountCents: 100000, Status: "paid"}},
			},
		},
		&mockEmployerAnalyticsGetter{},
		&mockEmployerTrendsGetter{},
	)
	r := httptest.NewRequest(http.MethodGet, "/v1/employers/dashboard", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.getDashboard(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp employerDashboardResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode error: %v", err)
	}
	if resp.SavedCandidatesCount != 5 {
		t.Fatalf("expected 5 saved, got %d", resp.SavedCandidatesCount)
	}
	if resp.UnlockedContactsCount != 3 {
		t.Fatalf("expected 3 unlocked, got %d", resp.UnlockedContactsCount)
	}
	if resp.ActiveEntitlement == nil {
		t.Fatal("expected active entitlement")
	}
}

func TestEmployersGetDashboardNoEntitlement(t *testing.T) {
	h := NewEmployersHandler(
		&mockEmployerDashboardGetter{
			agg: marketplace.EmployerDashboardAggregate{},
		},
		&mockEmployerAnalyticsGetter{},
		&mockEmployerTrendsGetter{},
	)
	r := httptest.NewRequest(http.MethodGet, "/v1/employers/dashboard", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.getDashboard(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp employerDashboardResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode error: %v", err)
	}
	if resp.ActiveEntitlement != nil {
		t.Fatal("expected nil entitlement")
	}
}

func TestEmployersGetDashboardProfileNotFound(t *testing.T) {
	h := NewEmployersHandler(
		&mockEmployerDashboardGetter{err: marketplace.ErrNotFound},
		&mockEmployerAnalyticsGetter{},
		&mockEmployerTrendsGetter{},
	)
	r := httptest.NewRequest(http.MethodGet, "/v1/employers/dashboard", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.getDashboard(w, r)
	if w.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", w.Code)
	}
}

func TestEmployersGetDashboardNoPrincipal(t *testing.T) {
	h := NewEmployersHandler(&mockEmployerDashboardGetter{}, &mockEmployerAnalyticsGetter{}, &mockEmployerTrendsGetter{})
	r := httptest.NewRequest(http.MethodGet, "/v1/employers/dashboard", nil)
	w := httptest.NewRecorder()
	h.getDashboard(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
}

func TestEmployersGetAnalyticsReturnsAggregate(t *testing.T) {
	remaining := int32(2)
	h := NewEmployersHandler(
		&mockEmployerDashboardGetter{},
		&mockEmployerAnalyticsGetter{
			agg: marketplace.EmployerAnalyticsAggregate{
				Overview: marketplace.EmployerAnalyticsOverview{
					ViewedProfiles:        48,
					ShortlistedCandidates: 12,
					ContactUnlocks:        8,
					UnlocksRemaining:      &remaining,
				},
				AccessUsage: &marketplace.EmployerAnalyticsAccessUsage{
					Tier:          "bronze",
					DaysRemaining: 15,
					UnlocksUsed:   3,
				},
			},
		},
		&mockEmployerTrendsGetter{},
	)
	r := httptest.NewRequest(http.MethodGet, "/v1/employers/analytics", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.getAnalytics(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp employerAnalyticsResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode error: %v", err)
	}
	if resp.Overview.ViewedProfiles != 48 {
		t.Fatalf("expected 48 viewed, got %d", resp.Overview.ViewedProfiles)
	}
	if resp.Overview.ContactUnlocks != 8 {
		t.Fatalf("expected 8 unlocks, got %d", resp.Overview.ContactUnlocks)
	}
	if resp.AccessUsage == nil {
		t.Fatal("expected access usage")
	}
}

func TestEmployersGetAnalyticsNoEntitlement(t *testing.T) {
	h := NewEmployersHandler(
		&mockEmployerDashboardGetter{},
		&mockEmployerAnalyticsGetter{},
		&mockEmployerTrendsGetter{},
	)
	r := httptest.NewRequest(http.MethodGet, "/v1/employers/analytics", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.getAnalytics(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp employerAnalyticsResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode error: %v", err)
	}
	if resp.AccessUsage != nil {
		t.Fatal("expected nil access usage")
	}
}

func TestEmployersGetTrendsDefaultPeriod(t *testing.T) {
	h := NewEmployersHandler(
		&mockEmployerDashboardGetter{},
		&mockEmployerAnalyticsGetter{},
		&mockEmployerTrendsGetter{
			data: marketplace.TrendsData{
				Searches: []marketplace.TrendPoint{{Date: "2026-11-29", Count: 5}},
				Saves:    []marketplace.TrendPoint{},
				Unlocks:  []marketplace.TrendPoint{},
			},
		},
	)
	r := httptest.NewRequest(http.MethodGet, "/v1/employers/analytics/trends", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.getTrends(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp trendsResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode error: %v", err)
	}
	if len(resp.Searches) != 1 {
		t.Fatalf("expected 1 search point, got %d", len(resp.Searches))
	}
}

func TestEmployersGetTrendsInvalidPeriod(t *testing.T) {
	h := NewEmployersHandler(&mockEmployerDashboardGetter{}, &mockEmployerAnalyticsGetter{}, &mockEmployerTrendsGetter{})
	r := httptest.NewRequest(http.MethodGet, "/v1/employers/analytics/trends?period=7d", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.getTrends(w, r)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", w.Code)
	}
}

func TestEmployersGetTrendsAllPeriod(t *testing.T) {
	h := NewEmployersHandler(
		&mockEmployerDashboardGetter{},
		&mockEmployerAnalyticsGetter{},
		&mockEmployerTrendsGetter{
			data: marketplace.TrendsData{
				Searches: []marketplace.TrendPoint{{Date: "2026-01-01", Count: 100}},
			},
		},
	)
	r := httptest.NewRequest(http.MethodGet, "/v1/employers/analytics/trends?period=all", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.getTrends(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp trendsResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode error: %v", err)
	}
	if len(resp.Searches) != 1 {
		t.Fatalf("expected 1 search point, got %d", len(resp.Searches))
	}
}

func TestEmployersGetTrendsEmptyData(t *testing.T) {
	h := NewEmployersHandler(
		&mockEmployerDashboardGetter{},
		&mockEmployerAnalyticsGetter{},
		&mockEmployerTrendsGetter{data: marketplace.TrendsData{}},
	)
	r := httptest.NewRequest(http.MethodGet, "/v1/employers/analytics/trends", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.getTrends(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp trendsResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode error: %v", err)
	}
	if len(resp.Searches) != 0 || len(resp.Saves) != 0 || len(resp.Unlocks) != 0 {
		t.Fatalf("expected empty arrays, got %+v", resp)
	}
}

func TestEmployersGetTrendsDatabaseError(t *testing.T) {
	h := NewEmployersHandler(
		&mockEmployerDashboardGetter{},
		&mockEmployerAnalyticsGetter{},
		&mockEmployerTrendsGetter{err: errors.New("connection refused")},
	)
	r := httptest.NewRequest(http.MethodGet, "/v1/employers/analytics/trends", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.getTrends(w, r)
	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503, got %d", w.Code)
	}
}
