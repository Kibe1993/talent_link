package marketplace

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

type mockEmployerRepo struct {
	profile        EmployerProfile
	err            error
	savedCount     int64
	savedErr       error
	unlockedCount  int64
	unlockedErr    error
	recentPayments []PaymentSummary
	paymentsErr    error
	ent            EntitlementWithTier
	entErr         error
	searchTrends   []TrendPoint
	saveTrends     []TrendPoint
	unlockTrends   []TrendPoint
	trendsErr      error
}

func (m *mockEmployerRepo) GetEmployerByUserID(_ context.Context, _ uuid.UUID) (EmployerProfile, error) {
	return m.profile, m.err
}

func (m *mockEmployerRepo) CountSavedCandidates(_ context.Context, _ uuid.UUID) (int64, error) {
	return m.savedCount, m.savedErr
}

func (m *mockEmployerRepo) CountUnlockedContacts(_ context.Context, _ uuid.UUID) (int64, error) {
	return m.unlockedCount, m.unlockedErr
}

func (m *mockEmployerRepo) GetRecentPayments(_ context.Context, _ uuid.UUID) ([]PaymentSummary, error) {
	return m.recentPayments, m.paymentsErr
}

func (m *mockEmployerRepo) GetActiveWithTier(_ context.Context, _ uuid.UUID) (EntitlementWithTier, error) {
	return m.ent, m.entErr
}

func (m *mockEmployerRepo) GetSearchTrends(_ context.Context, _ uuid.UUID, _ *pgtype.Timestamptz) ([]TrendPoint, error) {
	return m.searchTrends, m.trendsErr
}

func (m *mockEmployerRepo) GetSaveTrends(_ context.Context, _ uuid.UUID, _ *pgtype.Timestamptz) ([]TrendPoint, error) {
	return m.saveTrends, m.trendsErr
}

func (m *mockEmployerRepo) GetUnlockTrends(_ context.Context, _ uuid.UUID, _ *pgtype.Timestamptz) ([]TrendPoint, error) {
	return m.unlockTrends, m.trendsErr
}

type mockEventsReader struct {
	count int64
	err   error
}

func (m *mockEventsReader) CountDistinctViewedCandidatesForEmployer(_ context.Context, _ uuid.UUID) (int64, error) {
	return m.count, m.err
}

func (m *mockEventsReader) CountProfileViewsForCandidate(_ context.Context, _ uuid.UUID) (int64, error) {
	return m.count, m.err
}

func TestEmployersServiceGetByUserIDReturnsProfile(t *testing.T) {
	repo := &mockEmployerRepo{
		profile: EmployerProfile{ID: uuid.New(), Organization: "Acme Ltd"},
	}
	svc := NewEmployersService(repo, &mockEventsReader{})
	got, err := svc.GetByUserID(context.Background(), uuid.New())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.Organization != "Acme Ltd" {
		t.Fatalf("expected Acme Ltd, got %s", got.Organization)
	}
}

func TestEmployersServiceGetByUserIDNotFound(t *testing.T) {
	repo := &mockEmployerRepo{err: ErrNotFound}
	svc := NewEmployersService(repo, &mockEventsReader{})
	_, err := svc.GetByUserID(context.Background(), uuid.New())
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}

func TestEmployersServiceGetByUserIDPropagatesError(t *testing.T) {
	repo := &mockEmployerRepo{err: errors.New("connection refused")}
	svc := NewEmployersService(repo, &mockEventsReader{})
	_, err := svc.GetByUserID(context.Background(), uuid.New())
	if err == nil {
		t.Fatal("expected error to propagate")
	}
}

func TestEmployersServiceGetDashboardAggregateRealCounts(t *testing.T) {
	repo := &mockEmployerRepo{
		profile:        EmployerProfile{ID: uuid.New()},
		savedCount:     5,
		unlockedCount:  3,
		recentPayments: []PaymentSummary{{ID: "p1", AmountCents: 100000, Status: "paid"}},
		ent:            EntitlementWithTier{Tier: "Bronze", UnlockLimit: 5, UnlocksUsed: 2},
	}
	svc := NewEmployersService(repo, &mockEventsReader{})
	got, err := svc.GetDashboardAggregate(context.Background(), uuid.New())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.SavedCandidatesCount != 5 {
		t.Fatalf("expected 5 saved, got %d", got.SavedCandidatesCount)
	}
	if got.UnlockedContactsCount != 3 {
		t.Fatalf("expected 3 unlocked, got %d", got.UnlockedContactsCount)
	}
	if got.ActiveEntitlement == nil {
		t.Fatal("expected active entitlement")
	}
	if got.ActiveEntitlement.Tier != "bronze" {
		t.Fatalf("expected bronze tier, got %s", got.ActiveEntitlement.Tier)
	}
	if len(got.RecentPayments) != 1 {
		t.Fatalf("expected 1 payment, got %d", len(got.RecentPayments))
	}
}

func TestEmployersServiceGetDashboardAggregateNoEntitlement(t *testing.T) {
	repo := &mockEmployerRepo{
		profile: EmployerProfile{ID: uuid.New()},
		entErr:  pgx.ErrNoRows,
	}
	svc := NewEmployersService(repo, &mockEventsReader{})
	got, err := svc.GetDashboardAggregate(context.Background(), uuid.New())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.ActiveEntitlement != nil {
		t.Fatal("expected nil entitlement")
	}
	if got.UnlockedContactsCount != 0 {
		t.Fatalf("expected 0 unlocked, got %d", got.UnlockedContactsCount)
	}
}

func TestEmployersServiceGetDashboardAggregateNotFound(t *testing.T) {
	repo := &mockEmployerRepo{err: pgx.ErrNoRows}
	svc := NewEmployersService(repo, &mockEventsReader{})
	_, err := svc.GetDashboardAggregate(context.Background(), uuid.New())
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}

func TestEmployersServiceGetAnalyticsRealCounts(t *testing.T) {
	repo := &mockEmployerRepo{
		profile:       EmployerProfile{ID: uuid.New(), UserID: uuid.New()},
		savedCount:    12,
		unlockedCount: 8,
		ent:           EntitlementWithTier{Tier: "Bronze", UnlockLimit: 5, UnlocksUsed: 3},
	}
	events := &mockEventsReader{count: 48}
	svc := NewEmployersService(repo, events)
	got, err := svc.GetAnalytics(context.Background(), uuid.New())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.Overview.ViewedProfiles != 48 {
		t.Fatalf("expected 48 viewed, got %d", got.Overview.ViewedProfiles)
	}
	if got.Overview.ShortlistedCandidates != 12 {
		t.Fatalf("expected 12 shortlisted, got %d", got.Overview.ShortlistedCandidates)
	}
	if got.Overview.ContactUnlocks != 8 {
		t.Fatalf("expected 8 unlocks, got %d", got.Overview.ContactUnlocks)
	}
	if got.AccessUsage == nil {
		t.Fatal("expected access usage")
	}
	if got.AccessUsage.Tier != "bronze" {
		t.Fatalf("expected bronze, got %s", got.AccessUsage.Tier)
	}
}

func TestEmployersServiceGetAnalyticsNoEntitlement(t *testing.T) {
	repo := &mockEmployerRepo{
		profile: EmployerProfile{ID: uuid.New(), UserID: uuid.New()},
		entErr:  pgx.ErrNoRows,
	}
	svc := NewEmployersService(repo, &mockEventsReader{})
	got, err := svc.GetAnalytics(context.Background(), uuid.New())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.AccessUsage != nil {
		t.Fatal("expected nil access usage")
	}
}

func TestEmployersServiceGetTrends30d(t *testing.T) {
	repo := &mockEmployerRepo{
		profile:      EmployerProfile{ID: uuid.New()},
		searchTrends: []TrendPoint{{Date: "2026-11-28", Count: 5}, {Date: "2026-11-29", Count: 10}},
		saveTrends:   []TrendPoint{{Date: "2026-11-29", Count: 2}},
		unlockTrends: []TrendPoint{},
	}
	svc := NewEmployersService(repo, &mockEventsReader{})
	got, err := svc.GetTrends(context.Background(), uuid.New(), "30d")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(got.Searches) != 2 {
		t.Fatalf("expected 2 search points, got %d", len(got.Searches))
	}
	if got.Searches[0].Count != 5 {
		t.Fatalf("expected first count 5, got %d", got.Searches[0].Count)
	}
	if len(got.Saves) != 1 {
		t.Fatalf("expected 1 save point, got %d", len(got.Saves))
	}
}

func TestEmployersServiceGetTrendsAllPeriod(t *testing.T) {
	repo := &mockEmployerRepo{
		profile:      EmployerProfile{ID: uuid.New()},
		searchTrends: []TrendPoint{},
	}
	svc := NewEmployersService(repo, &mockEventsReader{})
	got, err := svc.GetTrends(context.Background(), uuid.New(), "all")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.Searches == nil {
		t.Fatal("expected non-nil searches array")
	}
}

func TestEmployersServiceGetTrendsEmptyData(t *testing.T) {
	repo := &mockEmployerRepo{
		profile: EmployerProfile{ID: uuid.New()},
	}
	svc := NewEmployersService(repo, &mockEventsReader{})
	got, err := svc.GetTrends(context.Background(), uuid.New(), "30d")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(got.Searches) != 0 || len(got.Saves) != 0 || len(got.Unlocks) != 0 {
		t.Fatalf("expected empty arrays, got %+v", got)
	}
}

func TestEmployersServiceGetTrendsNotFound(t *testing.T) {
	repo := &mockEmployerRepo{err: pgx.ErrNoRows}
	svc := NewEmployersService(repo, &mockEventsReader{})
	_, err := svc.GetTrends(context.Background(), uuid.New(), "30d")
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}
