package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"hrassistant/api/internal/marketplace"
	"hrassistant/api/internal/users"
)

func TestBronzeTierReceivesLimitedProfile(t *testing.T) {
	phone := "0700123456"
	email := "jane@example.com"
	h := NewCandidatesHandler(
		&mockCandidateProfileGetter{
			resp: marketplace.CandidateProfileResponse{
				ID:       uuid.New().String(),
				FullName: "Jane Doe",
				Phone:    &phone,
				Email:    &email,
				Skills:   []string{},
			},
		},
		&mockCandidateDashboardGetter{},
		&mockProfileViewRecorder{},
	)
	id := uuid.New()
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("id", id.String())
	r := httptest.NewRequest(http.MethodGet, "/v1/candidates/"+id.String(), nil)
	r = r.WithContext(context.WithValue(r.Context(), chi.RouteCtxKey, rctx))
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
	r = r.WithContext(withPrincipal(r.Context(), profile))
	w := httptest.NewRecorder()
	h.getByID(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp marketplace.CandidateProfileResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode error: %v", err)
	}
	if len(resp.Skills) != 0 {
		t.Fatalf("Bronze tier should receive empty skills, got %v", resp.Skills)
	}
}

func TestMessageSendWithoutUnlockReturns403(t *testing.T) {
	h := newMessagesTestHandler(&mockMessageSender{err: marketplace.ErrCandidateNotUnlocked}, nil, nil, nil, nil, nil)
	body, _ := json.Marshal(sendMessageRequest{
		CandidateID: uuid.New().String(),
		Subject:     "Hello",
		Body:        "Test",
	})
	r := httptest.NewRequest(http.MethodPost, "/v1/messages", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.send(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for messaging non-unlocked candidate, got %d", w.Code)
	}
	var problem map[string]string
	_ = json.Unmarshal(w.Body.Bytes(), &problem)
	if problem["code"] != "candidate_not_unlocked" {
		t.Fatalf("expected candidate_not_unlocked code, got %s", problem["code"])
	}
}

func TestEntitlementRejectsUnlockLimitReached(t *testing.T) {
	candidateID := uuid.New()
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("candidateId", candidateID.String())

	handler := requireEntitlement(&mockEntitlementChecker{
		employerID:  uuid.New(),
		entitlement: Entitlement{UnlockLimit: 5, UnlocksUsed: 5},
		unlocked:    true,
	}, "candidateId")(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
	r := httptest.NewRequest(http.MethodPost, "/v1/entitlements/unlock", nil)
	r = r.WithContext(withPrincipal(r.Context(), profile))
	r = r.WithContext(context.WithValue(r.Context(), chi.RouteCtxKey, rctx))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for unlock limit reached, got %d", w.Code)
	}
}

func TestEntitlementRejectsNotUnlockedForMessage(t *testing.T) {
	candidateID := uuid.New()
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("candidateId", candidateID.String())

	handler := requireEntitlement(&mockEntitlementChecker{
		employerID:  uuid.New(),
		entitlement: Entitlement{UnlockLimit: 5, UnlocksUsed: 1},
		unlocked:    false,
	}, "candidateId")(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	profile := users.Profile{
		User:  users.User{ID: uuid.New()},
		Roles: []string{users.RoleEmployer},
	}
	r := httptest.NewRequest(http.MethodPost, "/v1/messages", nil)
	r = r.WithContext(withPrincipal(r.Context(), profile))
	r = r.WithContext(context.WithValue(r.Context(), chi.RouteCtxKey, rctx))
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for not unlocked, got %d", w.Code)
	}
}
