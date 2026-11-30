package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	db "hrassistant/api/internal/db/sqlc"
	"hrassistant/api/internal/marketplace"
)

// TestDashboardIntegration seeds a candidate with profile views and shortlists,
// then asserts the dashboard aggregate returns real counts.
// Skipped when TEST_DATABASE_URL is not set.
func TestDashboardIntegration(t *testing.T) {
	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("set TEST_DATABASE_URL to run integration tests")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatalf("failed to connect: %v", err)
	}
	defer pool.Close()

	if err := pool.Ping(ctx); err != nil {
		t.Fatalf("failed to ping: %v", err)
	}

	queries := db.New(pool)
	repo := marketplace.NewPostgres(queries)
	eventsSvc := marketplace.NewEventsService(repo)
	candidatesSvc := marketplace.NewCandidatesService(repo, eventsSvc, repo)
	employersSvc := marketplace.NewEmployersService(repo, eventsSvc)

	candidateUserID := uuid.New()
	candidateProfileID := uuid.New()
	employerUserID := uuid.New()
	employerProfileID := uuid.New()

	cleanup := func() {
		_, _ = pool.Exec(ctx, "DELETE FROM profile_views WHERE candidate_id = $1", candidateProfileID)
		_, _ = pool.Exec(ctx, "DELETE FROM saved_candidates WHERE candidate_id = $1", candidateProfileID)
		_, _ = pool.Exec(ctx, "DELETE FROM search_events WHERE employer_id = $1", employerProfileID)
		_, _ = pool.Exec(ctx, "DELETE FROM candidate_profiles WHERE id = $1", candidateProfileID)
		_, _ = pool.Exec(ctx, "DELETE FROM employer_profiles WHERE id = $1", employerProfileID)
		_, _ = pool.Exec(ctx, "DELETE FROM users WHERE id IN ($1, $2)", candidateUserID, employerUserID)
	}
	defer cleanup()

	_, err = pool.Exec(ctx, "INSERT INTO users (id, clerk_user_id, email) VALUES ($1, $2, $3)", candidateUserID, "clerk-cand-"+candidateUserID.String(), "cand@test.com")
	if err != nil {
		t.Fatalf("seed user: %v", err)
	}
	_, err = pool.Exec(ctx, "INSERT INTO users (id, clerk_user_id, email) VALUES ($1, $2, $3)", employerUserID, "clerk-emp-"+employerUserID.String(), "emp@test.com")
	if err != nil {
		t.Fatalf("seed user: %v", err)
	}

	_, err = pool.Exec(ctx, "INSERT INTO candidate_profiles (id, user_id, name, headline, field, profile_status, verification_status, profile_completion) VALUES ($1, $2, 'Test Candidate', 'Developer', 'Tech', 'published', 'verified', 80)", candidateProfileID, candidateUserID)
	if err != nil {
		t.Fatalf("seed candidate: %v", err)
	}

	_, err = pool.Exec(ctx, "INSERT INTO employer_profiles (id, user_id, organization, business_email) VALUES ($1, $2, 'Test Co', 'testco@test.com')", employerProfileID, employerUserID)
	if err != nil {
		t.Fatalf("seed employer: %v", err)
	}

	for i := 0; i < 5; i++ {
		_, _ = pool.Exec(ctx, "INSERT INTO profile_views (candidate_id, viewer_id, viewer_role) VALUES ($1, $2, 'employer')", candidateProfileID, employerUserID)
	}
	for i := 0; i < 3; i++ {
		_, _ = pool.Exec(ctx, "INSERT INTO saved_candidates (employer_id, candidate_id) VALUES ($1, $2)", employerProfileID, candidateProfileID)
	}

	agg, err := candidatesSvc.GetDashboardAggregate(ctx, candidateUserID)
	if err != nil {
		t.Fatalf("GetDashboardAggregate: %v", err)
	}
	if agg.Activity.ProfileViews != 5 {
		t.Errorf("expected 5 profile views, got %d", agg.Activity.ProfileViews)
	}
	if agg.Activity.ShortlistedBy != 1 {
		t.Errorf("expected 1 shortlisted (distinct employer), got %d", agg.Activity.ShortlistedBy)
	}
	if agg.ProfileCompletion != 80 {
		t.Errorf("expected 80 completion, got %d", agg.ProfileCompletion)
	}
	if !agg.IsVerified {
		t.Error("expected verified")
	}

	for i := 0; i < 4; i++ {
		_, _ = pool.Exec(ctx, "INSERT INTO search_events (employer_id, query, filters, result_count) VALUES ($1, 'developer', '{}', 10)", employerProfileID)
	}

	trends, err := employersSvc.GetTrends(ctx, employerUserID, "30d")
	if err != nil {
		t.Fatalf("GetTrends: %v", err)
	}
	totalSearches := int32(0)
	for _, p := range trends.Searches {
		totalSearches += p.Count
	}
	if totalSearches != 4 {
		t.Errorf("expected 4 total searches, got %d", totalSearches)
	}

	_, _ = pool.Exec(ctx, "DELETE FROM profile_views WHERE candidate_id = $1", candidateProfileID)
	router := NewRouter(Dependencies{
		WebOrigin:  "http://localhost:3000",
		DB:         pool,
		Packages:   marketplace.NewPackagesService(repo),
		Candidates: NewCandidatesHandler(candidatesSvc, candidatesSvc, eventsSvc),
		Employers:  NewEmployersHandler(employersSvc, employersSvc, employersSvc),
	})

	r := httptest.NewRequest(http.MethodGet, "/v1/candidates/dashboard", nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 without auth, got %d", w.Code)
	}

	r2 := httptest.NewRequest(http.MethodGet, "/v1/employers/analytics/trends?period=invalid", nil)
	w2 := httptest.NewRecorder()
	router.ServeHTTP(w2, r2)
	if w2.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 without auth, got %d", w2.Code)
	}
}

// TestTrendsIntegration verifies trends return empty arrays for employer with no activity.
func TestTrendsIntegration(t *testing.T) {
	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("set TEST_DATABASE_URL to run integration tests")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatalf("failed to connect: %v", err)
	}
	defer pool.Close()

	queries := db.New(pool)
	repo := marketplace.NewPostgres(queries)
	eventsSvc := marketplace.NewEventsService(repo)
	employersSvc := marketplace.NewEmployersService(repo, eventsSvc)

	employerUserID := uuid.New()
	employerProfileID := uuid.New()

	defer func() {
		_, _ = pool.Exec(ctx, "DELETE FROM employer_profiles WHERE id = $1", employerProfileID)
		_, _ = pool.Exec(ctx, "DELETE FROM users WHERE id = $1", employerUserID)
	}()

	_, err = pool.Exec(ctx, "INSERT INTO users (id, clerk_user_id, email) VALUES ($1, $2, $3)", employerUserID, "clerk-trends-"+employerUserID.String(), "trends@test.com")
	if err != nil {
		t.Fatalf("seed user: %v", err)
	}
	_, err = pool.Exec(ctx, "INSERT INTO employer_profiles (id, user_id, organization, business_email) VALUES ($1, $2, 'Trends Co', 'trendsco@test.com')", employerProfileID, employerUserID)
	if err != nil {
		t.Fatalf("seed employer: %v", err)
	}

	for _, period := range []string{"30d", "90d", "all"} {
		trends, err := employersSvc.GetTrends(ctx, employerUserID, period)
		if err != nil {
			t.Fatalf("GetTrends(%s): %v", period, err)
		}
		if len(trends.Searches) != 0 {
			t.Errorf("period %s: expected empty searches, got %d", period, len(trends.Searches))
		}
		if len(trends.Saves) != 0 {
			t.Errorf("period %s: expected empty saves, got %d", period, len(trends.Saves))
		}
		if len(trends.Unlocks) != 0 {
			t.Errorf("period %s: expected empty unlocks, got %d", period, len(trends.Unlocks))
		}
	}

	router := NewRouter(Dependencies{
		WebOrigin: "http://localhost:3000",
		DB:        pool,
		Employers: NewEmployersHandler(employersSvc, employersSvc, employersSvc),
	})
	r := httptest.NewRequest(http.MethodGet, "/v1/employers/analytics/trends?period=7d", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	router.ServeHTTP(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 (no auth middleware in this router), got %d", w.Code)
	}

	var resp map[string]any
	_ = json.Unmarshal(w.Body.Bytes(), &resp)
}
