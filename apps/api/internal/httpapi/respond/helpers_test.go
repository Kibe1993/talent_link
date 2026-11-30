package respond

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

func TestParsePaginationDefaults(t *testing.T) {
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	p := ParsePagination(r)
	if p.Limit != defaultLimit {
		t.Fatalf("expected default limit %d, got %d", defaultLimit, p.Limit)
	}
	if p.Cursor != "" {
		t.Fatalf("expected empty cursor, got %q", p.Cursor)
	}
}

func TestParsePaginationCustomLimit(t *testing.T) {
	r := httptest.NewRequest(http.MethodGet, "/?limit=50&cursor=abc", nil)
	p := ParsePagination(r)
	if p.Limit != 50 {
		t.Fatalf("expected limit 50, got %d", p.Limit)
	}
	if p.Cursor != "abc" {
		t.Fatalf("expected(2) expected cursor abc, got %q", p.Cursor)
	}
}

func TestParsePaginationLimitClamped(t *testing.T) {
	r := httptest.NewRequest(http.MethodGet, "/?limit=999", nil)
	p := ParsePagination(r)
	if p.Limit != defaultLimit {
		t.Fatalf("expected default limit for over-max, got %d", p.Limit)
	}
}

func TestParsePaginationInvalidLimit(t *testing.T) {
	r := httptest.NewRequest(http.MethodGet, "/?limit=abc", nil)
	p := ParsePagination(r)
	if p.Limit != defaultLimit {
		t.Fatalf("expected default limit for invalid, got %d", p.Limit)
	}
}

func newChiRequest(method, path, paramKey, paramValue string) *http.Request {
	r := httptest.NewRequest(method, path, nil)
	rctx := chi.NewRouteContext()
	if paramKey != "" {
		rctx.URLParams.Add(paramKey, paramValue)
	}
	return r.WithContext(context.WithValue(r.Context(), chi.RouteCtxKey, rctx))
}

func TestParseUUIDParamValid(t *testing.T) {
	id := uuid.New()
	r := newChiRequest(http.MethodGet, "/", "id", id.String())
	parsed, ok := ParseUUIDParam(r, "id")
	if !ok {
		t.Fatal("expected ok=true for valid UUID")
	}
	if parsed != id {
		t.Fatalf("expected %s, got %s", id, parsed)
	}
}

func TestParseUUIDParamInvalid(t *testing.T) {
	r := newChiRequest(http.MethodGet, "/", "id", "not-a-uuid")
	_, ok := ParseUUIDParam(r, "id")
	if ok {
		t.Fatal("expected ok=false for invalid UUID")
	}
}

func TestParseUUIDParamMissing(t *testing.T) {
	r := newChiRequest(http.MethodGet, "/", "id", "")
	_, ok := ParseUUIDParam(r, "id")
	if ok {
		t.Fatal("expected ok=false for missing UUID")
	}
}
