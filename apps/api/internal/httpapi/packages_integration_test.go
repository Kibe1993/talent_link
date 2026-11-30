package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	db "hrassistant/api/internal/db/sqlc"
	"hrassistant/api/internal/marketplace"
)

// TestPackagesIntegration boots the real router with a real database and asserts
// GET /v1/packages returns 200 with the three seeded tiers.
// Skipped when TEST_DATABASE_URL is not set.
func TestPackagesIntegration(t *testing.T) {
	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("set TEST_DATABASE_URL to run integration tests")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatalf("failed to connect to test database: %v", err)
	}
	defer pool.Close()

	if err := pool.Ping(ctx); err != nil {
		t.Fatalf("failed to ping test database: %v", err)
	}

	queries := db.New(pool)
	repo := marketplace.NewPostgres(queries)
	packagesSvc := marketplace.NewPackagesService(repo)

	deps := Dependencies{
		WebOrigin: "http://localhost:3000",
		DB:        pool,
		Packages:  packagesSvc,
	}
	router := NewRouter(deps)

	r := httptest.NewRequest(http.MethodGet, "/v1/packages", nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, r)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
	}

	var resp packagesResponse
	if err := json.NewDecoder(w.Body).Decode(&resp); err != nil {
		t.Fatalf("failed to decode response: %v", err)
	}

	if len(resp.Packages) != 3 {
		t.Fatalf("expected 3 packages, got %d", len(resp.Packages))
	}

	tiers := make(map[string]bool)
	for _, pkg := range resp.Packages {
		tiers[pkg.Tier] = true
	}
	for _, expected := range []string{"bronze", "silver", "gold"} {
		if !tiers[expected] {
			t.Errorf("expected tier %q in response", expected)
		}
	}
}
