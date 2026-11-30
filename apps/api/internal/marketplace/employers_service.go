package marketplace

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"golang.org/x/sync/errgroup"
)

// EmployerRepository reads employer marketplace data.
type EmployerRepository interface {
	GetEmployerByUserID(ctx context.Context, userID uuid.UUID) (EmployerProfile, error)
	CountSavedCandidates(ctx context.Context, employerID uuid.UUID) (int64, error)
	CountUnlockedContacts(ctx context.Context, employerID uuid.UUID) (int64, error)
	GetRecentPayments(ctx context.Context, employerID uuid.UUID) ([]PaymentSummary, error)
	GetActiveWithTier(ctx context.Context, employerID uuid.UUID) (EntitlementWithTier, error)
	GetSearchTrends(ctx context.Context, employerID uuid.UUID, since *pgtype.Timestamptz) ([]TrendPoint, error)
	GetSaveTrends(ctx context.Context, employerID uuid.UUID, since *pgtype.Timestamptz) ([]TrendPoint, error)
	GetUnlockTrends(ctx context.Context, employerID uuid.UUID, since *pgtype.Timestamptz) ([]TrendPoint, error)
}

// EventsReader reads event aggregates (profile views, search events).
// Injected into EmployersService for analytics reads — wired in Phase 2.
type EventsReader interface {
	CountDistinctViewedCandidatesForEmployer(ctx context.Context, employerID uuid.UUID) (int64, error)
	CountProfileViewsForCandidate(ctx context.Context, candidateID uuid.UUID) (int64, error)
}

// EmployersService applies business rules over the employer repository.
type EmployersService struct {
	repo   EmployerRepository
	events EventsReader
}

func NewEmployersService(repo EmployerRepository, events EventsReader) *EmployersService {
	return &EmployersService{repo: repo, events: events}
}

// GetByUserID returns the employer profile for the given Clerk user ID.
func (s *EmployersService) GetByUserID(ctx context.Context, userID uuid.UUID) (EmployerProfile, error) {
	profile, err := s.repo.GetEmployerByUserID(ctx, userID)
	if err != nil {
		return EmployerProfile{}, err
	}
	return profile, nil
}

// GetDashboardAggregate returns the employer dashboard aggregate with real counts.
func (s *EmployersService) GetDashboardAggregate(ctx context.Context, userID uuid.UUID) (EmployerDashboardAggregate, error) {
	employer, err := s.repo.GetEmployerByUserID(ctx, userID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return EmployerDashboardAggregate{}, ErrNotFound
		}
		return EmployerDashboardAggregate{}, err
	}

	var (
		savedCount     int64
		unlockedCount  int64
		recentPayments []PaymentSummary
	)
	ent, entErr := s.repo.GetActiveWithTier(ctx, employer.ID)

	g, gctx := errgroup.WithContext(ctx)
	g.Go(func() error {
		c, err := s.repo.CountSavedCandidates(gctx, employer.ID)
		if err != nil {
			return err
		}
		savedCount = c
		return nil
	})
	g.Go(func() error {
		c, err := s.repo.CountUnlockedContacts(gctx, employer.ID)
		if err != nil {
			return err
		}
		unlockedCount = c
		return nil
	})
	g.Go(func() error {
		p, err := s.repo.GetRecentPayments(gctx, employer.ID)
		if err != nil {
			return err
		}
		recentPayments = p
		return nil
	})
	if err := g.Wait(); err != nil {
		slog.Error("employer.dashboard_aggregate_failed", "err", err, "user_id", userID)
		return EmployerDashboardAggregate{}, err
	}

	var entSummary *ActiveEntitlementSummary
	if entErr == nil {
		metrics := computeEntitlementMetrics(ent)
		entSummary = &metrics
	}

	if recentPayments == nil {
		recentPayments = []PaymentSummary{}
	}

	return EmployerDashboardAggregate{
		SavedCandidatesCount:  int32(savedCount),
		UnlockedContactsCount: int32(unlockedCount),
		JobListingsCount:      0,
		ActiveEntitlement:     entSummary,
		RecentPayments:        recentPayments,
	}, nil
}

// GetAnalytics returns the employer analytics aggregate.
func (s *EmployersService) GetAnalytics(ctx context.Context, userID uuid.UUID) (EmployerAnalyticsAggregate, error) {
	employer, err := s.repo.GetEmployerByUserID(ctx, userID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return EmployerAnalyticsAggregate{}, ErrNotFound
		}
		return EmployerAnalyticsAggregate{}, err
	}

	var (
		viewedProfiles int64
		shortlisted    int64
		contactUnlocks int64
		recentPayments []PaymentSummary
	)
	ent, entErr := s.repo.GetActiveWithTier(ctx, employer.ID)

	g, gctx := errgroup.WithContext(ctx)
	g.Go(func() error {
		c, err := s.events.CountDistinctViewedCandidatesForEmployer(gctx, employer.UserID)
		if err != nil {
			return err
		}
		viewedProfiles = c
		return nil
	})
	g.Go(func() error {
		c, err := s.repo.CountSavedCandidates(gctx, employer.ID)
		if err != nil {
			return err
		}
		shortlisted = c
		return nil
	})
	g.Go(func() error {
		c, err := s.repo.CountUnlockedContacts(gctx, employer.ID)
		if err != nil {
			return err
		}
		contactUnlocks = c
		return nil
	})
	g.Go(func() error {
		p, err := s.repo.GetRecentPayments(gctx, employer.ID)
		if err != nil {
			return err
		}
		recentPayments = p
		return nil
	})
	if err := g.Wait(); err != nil {
		slog.Error("employer.analytics_failed", "err", err, "user_id", userID)
		return EmployerAnalyticsAggregate{}, err
	}

	var (
		unlocksRemaining *int32
		accessUsage      *EmployerAnalyticsAccessUsage
	)
	if entErr == nil {
		metrics := computeEntitlementMetrics(ent)
		unlocksRemaining = metrics.UnlocksRemaining
		accessUsage = &EmployerAnalyticsAccessUsage{
			Tier:             tierFromName(ent.Tier),
			DaysRemaining:    metrics.DaysRemaining,
			UnlocksUsed:      ent.UnlocksUsed,
			UnlocksRemaining: metrics.UnlocksRemaining,
			ExpiresAt:        ent.ExpiresAt,
		}
	}

	if recentPayments == nil {
		recentPayments = []PaymentSummary{}
	}

	return EmployerAnalyticsAggregate{
		Overview: EmployerAnalyticsOverview{
			ViewedProfiles:        int32(viewedProfiles),
			ShortlistedCandidates: int32(shortlisted),
			ContactUnlocks:        int32(contactUnlocks),
			UnlocksRemaining:      unlocksRemaining,
		},
		AccessUsage:    accessUsage,
		RecentPayments: recentPayments,
	}, nil
}

// GetTrends returns time-series data for employer activity.
func (s *EmployersService) GetTrends(ctx context.Context, userID uuid.UUID, period string) (TrendsData, error) {
	employer, err := s.repo.GetEmployerByUserID(ctx, userID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return TrendsData{}, ErrNotFound
		}
		return TrendsData{}, err
	}

	since := periodToSince(period)

	var (
		searches []TrendPoint
		saves    []TrendPoint
		unlocks  []TrendPoint
	)

	g, gctx := errgroup.WithContext(ctx)
	g.Go(func() error {
		r, err := s.repo.GetSearchTrends(gctx, employer.ID, since)
		if err != nil {
			return err
		}
		searches = r
		return nil
	})
	g.Go(func() error {
		r, err := s.repo.GetSaveTrends(gctx, employer.ID, since)
		if err != nil {
			return err
		}
		saves = r
		return nil
	})
	g.Go(func() error {
		r, err := s.repo.GetUnlockTrends(gctx, employer.ID, since)
		if err != nil {
			return err
		}
		unlocks = r
		return nil
	})
	if err := g.Wait(); err != nil {
		slog.Error("employer.trends_failed", "err", err, "user_id", userID)
		return TrendsData{}, err
	}

	if searches == nil {
		searches = []TrendPoint{}
	}
	if saves == nil {
		saves = []TrendPoint{}
	}
	if unlocks == nil {
		unlocks = []TrendPoint{}
	}

	return TrendsData{Searches: searches, Saves: saves, Unlocks: unlocks}, nil
}

func periodToSince(period string) *pgtype.Timestamptz {
	var d time.Duration
	switch period {
	case "30d":
		d = 30 * 24 * time.Hour
	case "90d":
		d = 90 * 24 * time.Hour
	default:
		return nil
	}
	t := time.Now().Add(-d)
	return &pgtype.Timestamptz{Time: t, Valid: true}
}

func computeEntitlementMetrics(ent EntitlementWithTier) ActiveEntitlementSummary {
	remaining := computeRemaining(ent.UnlockLimit, ent.UnlocksUsed)
	daysRemaining := int32(0)
	if ent.ExpiresAt.After(time.Now()) {
		daysRemaining = int32(ent.ExpiresAt.Sub(time.Now()).Hours() / 24)
	}
	return ActiveEntitlementSummary{
		Tier:             tierFromName(ent.Tier),
		UnlocksUsed:      ent.UnlocksUsed,
		UnlocksRemaining: remaining,
		DaysRemaining:    daysRemaining,
		ExpiresAt:        ent.ExpiresAt,
	}
}
