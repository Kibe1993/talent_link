package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/google/uuid"

	"hrassistant/api/internal/marketplace"
	"hrassistant/api/internal/users"
)

type mockProfileViewRecorder struct {
	err error
}

func (m *mockProfileViewRecorder) RecordProfileView(_ context.Context, _, _ uuid.UUID, _ string) error {
	return m.err
}

type mockSearchEventRecorder struct {
	err error
}

func (m *mockSearchEventRecorder) RecordSearchEvent(_ context.Context, _ uuid.UUID, _ string, _ any, _ int32) error {
	return m.err
}

type mockEmployerResolver struct {
	profile marketplace.EmployerProfile
	err     error
}

func (m *mockEmployerResolver) GetByUserID(_ context.Context, _ uuid.UUID) (marketplace.EmployerProfile, error) {
	return m.profile, m.err
}

func employerPrincipal() users.Profile {
	return users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
}

func TestRecordProfileViewReturns204(t *testing.T) {
	h := NewEventsHandler(&mockProfileViewRecorder{}, &mockSearchEventRecorder{}, &mockEmployerResolver{})
	body, _ := json.Marshal(profileViewRequest{CandidateID: uuid.New().String()})
	r := httptest.NewRequest(http.MethodPost, "/v1/events/profile-view", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.recordProfileView(w, r)
	if w.Code != http.StatusNoContent {
		t.Fatalf("expected 204, got %d", w.Code)
	}
}

func TestRecordProfileViewDatabaseErrorStillReturns204(t *testing.T) {
	h := NewEventsHandler(&mockProfileViewRecorder{err: errors.New("db error")}, &mockSearchEventRecorder{}, &mockEmployerResolver{})
	body, _ := json.Marshal(profileViewRequest{CandidateID: uuid.New().String()})
	r := httptest.NewRequest(http.MethodPost, "/v1/events/profile-view", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.recordProfileView(w, r)
	if w.Code != http.StatusNoContent {
		t.Fatalf("expected 204 even on db error, got %d", w.Code)
	}
}

func TestRecordProfileViewInvalidBody(t *testing.T) {
	h := NewEventsHandler(&mockProfileViewRecorder{}, &mockSearchEventRecorder{}, &mockEmployerResolver{})
	r := httptest.NewRequest(http.MethodPost, "/v1/events/profile-view", bytes.NewReader([]byte("not json")))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.recordProfileView(w, r)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", w.Code)
	}
}

func TestRecordProfileViewInvalidCandidateID(t *testing.T) {
	h := NewEventsHandler(&mockProfileViewRecorder{}, &mockSearchEventRecorder{}, &mockEmployerResolver{})
	body, _ := json.Marshal(profileViewRequest{CandidateID: "not-a-uuid"})
	r := httptest.NewRequest(http.MethodPost, "/v1/events/profile-view", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.recordProfileView(w, r)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", w.Code)
	}
}

func TestRecordProfileViewMissingPrincipal(t *testing.T) {
	h := NewEventsHandler(&mockProfileViewRecorder{}, &mockSearchEventRecorder{}, &mockEmployerResolver{})
	body, _ := json.Marshal(profileViewRequest{CandidateID: uuid.New().String()})
	r := httptest.NewRequest(http.MethodPost, "/v1/events/profile-view", bytes.NewReader(body))
	w := httptest.NewRecorder()
	h.recordProfileView(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
}

func TestRecordSearchReturns204(t *testing.T) {
	h := NewEventsHandler(&mockProfileViewRecorder{}, &mockSearchEventRecorder{}, &mockEmployerResolver{
		profile: marketplace.EmployerProfile{ID: uuid.New()},
	})
	body, _ := json.Marshal(searchEventRequest{Query: "developer", Filters: map[string]any{"county": "nairobi"}, ResultCount: 5})
	r := httptest.NewRequest(http.MethodPost, "/v1/events/search", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.recordSearch(w, r)
	if w.Code != http.StatusNoContent {
		t.Fatalf("expected 204, got %d", w.Code)
	}
}

func TestRecordSearchDatabaseErrorStillReturns204(t *testing.T) {
	h := NewEventsHandler(&mockProfileViewRecorder{}, &mockSearchEventRecorder{err: errors.New("db error")}, &mockEmployerResolver{
		profile: marketplace.EmployerProfile{ID: uuid.New()},
	})
	body, _ := json.Marshal(searchEventRequest{Query: "developer", ResultCount: 0})
	r := httptest.NewRequest(http.MethodPost, "/v1/events/search", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.recordSearch(w, r)
	if w.Code != http.StatusNoContent {
		t.Fatalf("expected 204 even on db error, got %d", w.Code)
	}
}

func TestRecordSearchEmptyQuery(t *testing.T) {
	h := NewEventsHandler(&mockProfileViewRecorder{}, &mockSearchEventRecorder{}, &mockEmployerResolver{})
	body, _ := json.Marshal(searchEventRequest{Query: "", ResultCount: 0})
	r := httptest.NewRequest(http.MethodPost, "/v1/events/search", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.recordSearch(w, r)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for empty query, got %d", w.Code)
	}
}

func TestRecordSearchNegativeResultCount(t *testing.T) {
	h := NewEventsHandler(&mockProfileViewRecorder{}, &mockSearchEventRecorder{}, &mockEmployerResolver{})
	body, _ := json.Marshal(searchEventRequest{Query: "developer", ResultCount: -1})
	r := httptest.NewRequest(http.MethodPost, "/v1/events/search", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.recordSearch(w, r)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for negative resultCount, got %d", w.Code)
	}
}

func TestRecordSearchInvalidBody(t *testing.T) {
	h := NewEventsHandler(&mockProfileViewRecorder{}, &mockSearchEventRecorder{}, &mockEmployerResolver{})
	r := httptest.NewRequest(http.MethodPost, "/v1/events/search", bytes.NewReader([]byte("not json")))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.recordSearch(w, r)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", w.Code)
	}
}

func TestRecordSearchEmployerNotFound(t *testing.T) {
	h := NewEventsHandler(&mockProfileViewRecorder{}, &mockSearchEventRecorder{}, &mockEmployerResolver{
		err: marketplace.ErrNotFound,
	})
	body, _ := json.Marshal(searchEventRequest{Query: "developer", ResultCount: 0})
	r := httptest.NewRequest(http.MethodPost, "/v1/events/search", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.recordSearch(w, r)
	if w.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for missing employer profile, got %d", w.Code)
	}
}

func TestRecordSearchMissingPrincipal(t *testing.T) {
	h := NewEventsHandler(&mockProfileViewRecorder{}, &mockSearchEventRecorder{}, &mockEmployerResolver{})
	body, _ := json.Marshal(searchEventRequest{Query: "developer", ResultCount: 0})
	r := httptest.NewRequest(http.MethodPost, "/v1/events/search", bytes.NewReader(body))
	w := httptest.NewRecorder()
	h.recordSearch(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
}
