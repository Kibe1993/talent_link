package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/google/uuid"

	"hrassistant/api/internal/auth"
	"hrassistant/api/internal/counties"
	"hrassistant/api/internal/httpapi/respond"
	"hrassistant/api/internal/users"
)

func TestHealthAndUnauthorizedAdmin(t *testing.T) {
	router := NewRouter(Dependencies{
		WebOrigin: "http://localhost:3000",
		DB:        pingOK{},
		Counties:  countyList{items: []counties.County{{ID: "1", Code: "047", Name: "Nairobi"}}},
		Users:     &fakeAccounts{},
	})

	status := getStatus(t, router, "/health", "")
	if status != http.StatusOK {
		t.Fatalf("health status = %d", status)
	}
	status = getStatus(t, router, "/v1/counties", "")
	if status != http.StatusOK {
		t.Fatalf("counties status = %d", status)
	}

	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "/v1/me", nil)
	router.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusServiceUnavailable {
		t.Fatalf("me without clerk config = %d", recorder.Code)
	}
	assertCode(t, recorder, "auth_not_configured")
}

func TestMeAndAdminRole(t *testing.T) {
	accounts := &fakeAccounts{profile: users.Profile{
		User:  users.User{ID: uuid.New(), ClerkUserID: "user_1", Status: users.StatusActive},
		Roles: []string{},
	}}
	router := NewRouter(Dependencies{
		WebOrigin: "http://localhost:3000",
		DB:        pingOK{},
		Counties:  countyList{},
		Verifier:  tokenOK{},
		Users:     accounts,
	})

	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "/v1/me", nil)
	request.Header.Set("Authorization", "Bearer good")
	router.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusOK {
		t.Fatalf("me status = %d body = %s", recorder.Code, recorder.Body.String())
	}

	recorder = httptest.NewRecorder()
	request = httptest.NewRequest(http.MethodGet, "/v1/admin/ping", nil)
	request.Header.Set("Authorization", "Bearer good")
	router.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusForbidden {
		t.Fatalf("admin status = %d", recorder.Code)
	}
	assertCode(t, recorder, "forbidden")

	accounts.profile.Roles = []string{users.RoleAdmin}
	recorder = httptest.NewRecorder()
	request = httptest.NewRequest(http.MethodGet, "/v1/admin/ping", nil)
	request.Header.Set("Authorization", "Bearer good")
	router.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusOK {
		t.Fatalf("admin allowed status = %d", recorder.Code)
	}
}

func TestReadyFailure(t *testing.T) {
	router := NewRouter(Dependencies{
		WebOrigin: "http://localhost:3000",
		DB:        pingFail{},
		Counties:  countyList{},
		Users:     &fakeAccounts{},
	})
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "/ready", nil)
	router.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusServiceUnavailable {
		t.Fatalf("ready status = %d", recorder.Code)
	}
	assertCode(t, recorder, "database_unavailable")
}

func TestWebhookRejectsBadSignature(t *testing.T) {
	router := NewRouter(Dependencies{
		WebOrigin:       "http://localhost:3000",
		DB:              pingOK{},
		Counties:        countyList{},
		Users:           &fakeAccounts{events: map[string]struct{}{}},
		WebhookVerifier: hookFail{},
	})
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodPost, "/v1/webhooks/clerk", nil)
	router.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusUnauthorized {
		t.Fatalf("webhook status = %d", recorder.Code)
	}
}

type pingOK struct{}

func (pingOK) Ping(context.Context) error { return nil }

type pingFail struct{}

func (pingFail) Ping(context.Context) error { return errors.New("down") }

type countyList struct {
	items []counties.County
}

func (c countyList) List(context.Context) ([]counties.County, error) { return c.items, nil }

type tokenOK struct{}

func (tokenOK) Verify(context.Context, string) (auth.Identity, error) {
	return auth.Identity{ClerkUserID: "user_1"}, nil
}

type fakeAccounts struct {
	profile users.Profile
	events  map[string]struct{}
}

func (f *fakeAccounts) Sync(context.Context, auth.Identity) (users.Profile, error) {
	return f.profile, nil
}

func (f *fakeAccounts) ApplyWebhook(_ context.Context, eventID, _, _, _ string) error {
	if _, exists := f.events[eventID]; exists {
		return users.ErrDuplicateEvent
	}
	if f.events == nil {
		f.events = map[string]struct{}{}
	}
	f.events[eventID] = struct{}{}
	return nil
}

func (f *fakeAccounts) AssignAdminRole(_ context.Context, clerkUserID string, email *string) (users.User, error) {
	if clerkUserID == "" {
		return users.User{}, users.ErrInvalidRequest
	}
	return users.User{ID: uuid.New(), ClerkUserID: clerkUserID, Email: email, Status: users.StatusActive}, nil
}

type hookFail struct{}

func (hookFail) Verify([]byte, http.Header) error { return errors.New("bad signature") }

func getStatus(t *testing.T, handler http.Handler, path, token string) int {
	t.Helper()
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, path, nil)
	if token != "" {
		request.Header.Set("Authorization", "Bearer "+token)
	}
	handler.ServeHTTP(recorder, request)
	return recorder.Code
}

func assertCode(t *testing.T, recorder *httptest.ResponseRecorder, code string) {
	t.Helper()
	var problem respond.Problem
	if err := json.Unmarshal(recorder.Body.Bytes(), &problem); err != nil {
		t.Fatal(err)
	}
	if problem.Code != code {
		t.Fatalf("code = %s", problem.Code)
	}
}
