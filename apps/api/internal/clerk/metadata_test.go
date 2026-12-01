package clerk

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestHTTPMetadataWriter_Success(t *testing.T) {
	var gotPath, gotAuth, gotBody string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotPath = r.URL.Path
		gotAuth = r.Header.Get("Authorization")
		body, _ := io.ReadAll(r.Body)
		gotBody = string(body)
		w.WriteHeader(http.StatusOK)
	}))
	defer server.Close()

	w := &HTTPMetadataWriter{secretKey: "sk_test_123", baseURL: server.URL, client: server.Client()}
	err := w.Write(context.Background(), "user_abc", map[string]any{"adminRole": "admin"})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if gotPath != "/v1/users/user_abc/metadata" {
		t.Errorf("path = %s, want /v1/users/user_abc/metadata", gotPath)
	}
	if gotAuth != "Bearer sk_test_123" {
		t.Errorf("auth = %s, want Bearer sk_test_123", gotAuth)
	}
	var parsed map[string]any
	if err := json.Unmarshal([]byte(gotBody), &parsed); err != nil {
		t.Fatalf("invalid JSON body: %v", err)
	}
	pub, ok := parsed["publicMetadata"].(map[string]any)
	if !ok {
		t.Fatal("publicMetadata not a map")
	}
	if pub["adminRole"] != "admin" {
		t.Errorf("adminRole = %v, want admin", pub["adminRole"])
	}
}

func TestHTTPMetadataWriter_4xxError(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusBadRequest)
	}))
	defer server.Close()

	w := &HTTPMetadataWriter{secretKey: "sk_test", baseURL: server.URL, client: server.Client()}
	err := w.Write(context.Background(), "user_abc", map[string]any{"adminRole": "admin"})
	if err == nil {
		t.Fatal("expected error for 4xx, got nil")
	}
	if !strings.Contains(err.Error(), "400") {
		t.Errorf("error should contain status 400: %v", err)
	}
}

func TestHTTPMetadataWriter_5xxError(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
	}))
	defer server.Close()

	w := &HTTPMetadataWriter{secretKey: "sk_test", baseURL: server.URL, client: server.Client()}
	err := w.Write(context.Background(), "user_abc", map[string]any{"adminRole": "admin"})
	if err == nil {
		t.Fatal("expected error for 5xx, got nil")
	}
}

func TestHTTPMetadataWriter_NetworkError(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	server.Close()

	w := &HTTPMetadataWriter{secretKey: "sk_test", baseURL: server.URL, client: server.Client()}
	err := w.Write(context.Background(), "user_abc", map[string]any{"adminRole": "admin"})
	if err == nil {
		t.Fatal("expected network error, got nil")
	}
}
