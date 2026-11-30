package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"hrassistant/api/internal/marketplace"
	"hrassistant/api/internal/users"
)

type mockCandidateProfileGetter struct {
	resp marketplace.CandidateProfileResponse
	err  error
}

func (m *mockCandidateProfileGetter) GetByID(_ context.Context, _ uuid.UUID, _ *uuid.UUID, _ string) (marketplace.CandidateProfileResponse, error) {
	return m.resp, m.err
}

type mockCandidateDashboardGetter struct {
	agg marketplace.CandidateDashboardAggregate
	err error
}

func (m *mockCandidateDashboardGetter) GetDashboardAggregate(_ context.Context, _ uuid.UUID) (marketplace.CandidateDashboardAggregate, error) {
	return m.agg, m.err
}

func candidatePrincipal() users.Profile {
	return users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleCandidate},
	}
}

func TestCandidatesGetByIDReturnsProfile(t *testing.T) {
	phone := "0700123456"
	email := "jane@example.com"
	h := NewCandidatesHandler(
		&mockCandidateProfileGetter{
			resp: marketplace.CandidateProfileResponse{
				ID:       uuid.New().String(),
				FullName: "Jane Doe",
				Phone:    &phone,
				Email:    &email,
				Skills:   []string{"Go"},
			},
		},
		&mockCandidateDashboardGetter{},
		&mockProfileViewRecorder{},
	)
	r := httptest.NewRequest(http.MethodGet, "/v1/candidates/"+uuid.New().String(), nil)
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("id", uuid.New().String())
	r = r.WithContext(context.WithValue(r.Context(), chi.RouteCtxKey, rctx))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.getByID(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp marketplace.CandidateProfileResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode error: %v", err)
	}
	if resp.FullName != "Jane Doe" {
		t.Fatalf("expected Jane Doe, got %s", resp.FullName)
	}
}

func TestCandidatesGetByIDInvalidUUID(t *testing.T) {
	h := NewCandidatesHandler(&mockCandidateProfileGetter{}, &mockCandidateDashboardGetter{}, &mockProfileViewRecorder{})
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("id", "not-a-uuid")
	r := httptest.NewRequest(http.MethodGet, "/v1/candidates/not-a-uuid", nil)
	r = r.WithContext(context.WithValue(r.Context(), chi.RouteCtxKey, rctx))
	w := httptest.NewRecorder()
	h.getByID(w, r)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", w.Code)
	}
}

func TestCandidatesGetByIDNotFound(t *testing.T) {
	h := NewCandidatesHandler(
		&mockCandidateProfileGetter{err: marketplace.ErrNotFound},
		&mockCandidateDashboardGetter{},
		&mockProfileViewRecorder{},
	)
	rctx := chi.NewRouteContext()
	id := uuid.New()
	rctx.URLParams.Add("id", id.String())
	r := httptest.NewRequest(http.MethodGet, "/v1/candidates/"+id.String(), nil)
	r = r.WithContext(context.WithValue(r.Context(), chi.RouteCtxKey, rctx))
	w := httptest.NewRecorder()
	h.getByID(w, r)
	if w.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", w.Code)
	}
}

func TestCandidatesGetByIDAnonymousAccess(t *testing.T) {
	h := NewCandidatesHandler(
		&mockCandidateProfileGetter{
			resp: marketplace.CandidateProfileResponse{ID: uuid.New().String(), FullName: "Jane Doe"},
		},
		&mockCandidateDashboardGetter{},
		&mockProfileViewRecorder{},
	)
	rctx := chi.NewRouteContext()
	id := uuid.New()
	rctx.URLParams.Add("id", id.String())
	r := httptest.NewRequest(http.MethodGet, "/v1/candidates/"+id.String(), nil)
	r = r.WithContext(context.WithValue(r.Context(), chi.RouteCtxKey, rctx))
	w := httptest.NewRecorder()
	h.getByID(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 for anonymous, got %d", w.Code)
	}
}

func TestCandidatesGetDashboardReturnsAggregate(t *testing.T) {
	plan := "silver"
	h := NewCandidatesHandler(
		&mockCandidateProfileGetter{},
		&mockCandidateDashboardGetter{
			agg: marketplace.CandidateDashboardAggregate{
				ProfileCompletion: 85,
				Status:            "published",
				IsVerified:        true,
				Plan:              &plan,
				Activity:          marketplace.CandidateActivity{ProfileViews: 12, ShortlistedBy: 3},
			},
		},
		&mockProfileViewRecorder{},
	)
	r := httptest.NewRequest(http.MethodGet, "/v1/candidates/dashboard", nil)
	r = r.WithContext(withPrincipal(r.Context(), candidatePrincipal()))
	w := httptest.NewRecorder()
	h.getDashboard(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp candidateDashboardResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode error: %v", err)
	}
	if resp.ProfileCompletion != 85 {
		t.Fatalf("expected 85, got %d", resp.ProfileCompletion)
	}
	if resp.Activity.ProfileViews != 12 {
		t.Fatalf("expected 12 views, got %d", resp.Activity.ProfileViews)
	}
}

func TestCandidatesGetDashboardProfileNotFound(t *testing.T) {
	h := NewCandidatesHandler(
		&mockCandidateProfileGetter{},
		&mockCandidateDashboardGetter{err: marketplace.ErrNotFound},
		&mockProfileViewRecorder{},
	)
	r := httptest.NewRequest(http.MethodGet, "/v1/candidates/dashboard", nil)
	r = r.WithContext(withPrincipal(r.Context(), candidatePrincipal()))
	w := httptest.NewRecorder()
	h.getDashboard(w, r)
	if w.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", w.Code)
	}
}

func TestCandidatesGetDashboardNoPrincipal(t *testing.T) {
	h := NewCandidatesHandler(&mockCandidateProfileGetter{}, &mockCandidateDashboardGetter{}, &mockProfileViewRecorder{})
	r := httptest.NewRequest(http.MethodGet, "/v1/candidates/dashboard", nil)
	w := httptest.NewRecorder()
	h.getDashboard(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
}

func TestCandidatesGetDashboardDatabaseError(t *testing.T) {
	h := NewCandidatesHandler(
		&mockCandidateProfileGetter{},
		&mockCandidateDashboardGetter{err: errors.New("connection refused")},
		&mockProfileViewRecorder{},
	)
	r := httptest.NewRequest(http.MethodGet, "/v1/candidates/dashboard", nil)
	r = r.WithContext(withPrincipal(r.Context(), candidatePrincipal()))
	w := httptest.NewRecorder()
	h.getDashboard(w, r)
	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503, got %d", w.Code)
	}
}
