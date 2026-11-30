package marketplace

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"golang.org/x/sync/errgroup"
)

// CandidateRepository reads candidate marketplace data.
type CandidateRepository interface {
	GetCandidateByUserID(ctx context.Context, userID uuid.UUID) (CandidateProfile, error)
	GetCandidateByID(ctx context.Context, id uuid.UUID) (CandidateProfile, error)
	CountShortlistedForCandidate(ctx context.Context, candidateID uuid.UUID) (int64, error)
}

// EntitlementReader reads entitlement state for tier-gating.
type EntitlementReader interface {
	GetActiveWithTier(ctx context.Context, employerID uuid.UUID) (EntitlementWithTier, error)
	IsUnlocked(ctx context.Context, employerID, candidateID uuid.UUID) (bool, error)
}

// EntitlementWithTier is the active entitlement with the package tier name.
type EntitlementWithTier struct {
	Tier        string
	UnlocksUsed int32
	UnlockLimit int32
	ExpiresAt   time.Time
}

// CandidatesService applies business rules over the candidate repository.
type CandidatesService struct {
	repo         CandidateRepository
	events       EventsReader
	entitlements EntitlementReader
}

func NewCandidatesService(repo CandidateRepository, events EventsReader, ent EntitlementReader) *CandidatesService {
	return &CandidatesService{repo: repo, events: events, entitlements: ent}
}

// GetByUserID returns the candidate profile for the given Clerk user ID.
func (s *CandidatesService) GetByUserID(ctx context.Context, userID uuid.UUID) (CandidateProfile, error) {
	profile, err := s.repo.GetCandidateByUserID(ctx, userID)
	if err != nil {
		return CandidateProfile{}, err
	}
	return profile, nil
}

// GetByID returns a candidate profile with tier-gated private fields.
// Owner and admin see all fields. Employers with an active entitlement and
// unlocked contact see phone/email. Bronze employers see basic fields only;
// Silver/Gold see the full profile. Anonymous callers see public fields only.
func (s *CandidatesService) GetByID(ctx context.Context, id uuid.UUID, viewerID *uuid.UUID, viewerRole string) (CandidateProfileResponse, error) {
	profile, err := s.repo.GetCandidateByID(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CandidateProfileResponse{}, ErrNotFound
		}
		return CandidateProfileResponse{}, err
	}

	isOwner := viewerID != nil && *viewerID == profile.UserID
	isAdmin := viewerRole == "admin"

	if isOwner || isAdmin {
		status := profile.ProfileStatus
		return toResponse(profile, &profile.Phone, &profile.Email, &status), nil
	}

	if viewerRole == "employer" && viewerID != nil {
		return s.employerView(ctx, profile, *viewerID)
	}

	resp := toResponse(profile, nil, nil, nil)
	resp.Skills = []string{}
	resp.ExperienceYears = 0
	return resp, nil
}

func (s *CandidatesService) employerView(ctx context.Context, profile CandidateProfile, employerUserID uuid.UUID) (CandidateProfileResponse, error) {
	ent, err := s.entitlements.GetActiveWithTier(ctx, employerUserID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) || errors.Is(err, ErrNoActiveEntitlement) {
			return toResponse(profile, nil, nil, nil), nil
		}
		return CandidateProfileResponse{}, err
	}

	unlocked, err := s.entitlements.IsUnlocked(ctx, employerUserID, profile.ID)
	if err != nil {
		return CandidateProfileResponse{}, err
	}

	var phone, email *string
	if unlocked {
		phone = &profile.Phone
		email = &profile.Email
	}

	resp := toResponse(profile, phone, email, nil)

	tier := tierFromName(ent.Tier)
	if tier != "silver" && tier != "gold" {
		resp.Skills = []string{}
		resp.ExperienceYears = 0
	}

	return resp, nil
}

func toResponse(p CandidateProfile, phone, email, status *string) CandidateProfileResponse {
	return CandidateProfileResponse{
		ID:                p.ID.String(),
		FullName:          p.Name,
		Occupation:        p.Headline,
		Industry:          p.Field,
		County:            "",
		ExperienceYears:   p.Years,
		Bio:               p.Bio,
		Skills:            p.Skills,
		ProfileCompletion: p.ProfileCompletion,
		IsVerified:        p.VerificationStatus == "verified",
		Phone:             phone,
		Email:             email,
		Status:            status,
	}
}

// GetDashboardAggregate returns the candidate dashboard aggregate with real counts.
func (s *CandidatesService) GetDashboardAggregate(ctx context.Context, userID uuid.UUID) (CandidateDashboardAggregate, error) {
	profile, err := s.repo.GetCandidateByUserID(ctx, userID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CandidateDashboardAggregate{}, ErrNotFound
		}
		return CandidateDashboardAggregate{}, err
	}

	status := profile.ProfileStatus
	if isStale(profile.UpdatedAt) {
		status = "hidden-inactivity"
	}

	plan := planFromCategory(profile.PremiumCategory)

	var (
		profileViews  int64
		shortlistedBy int64
	)

	g, gctx := errgroup.WithContext(ctx)
	g.Go(func() error {
		v, err := s.events.CountProfileViewsForCandidate(gctx, profile.ID)
		if err != nil {
			return err
		}
		profileViews = v
		return nil
	})
	g.Go(func() error {
		c, err := s.repo.CountShortlistedForCandidate(gctx, profile.ID)
		if err != nil {
			return err
		}
		shortlistedBy = c
		return nil
	})
	if err := g.Wait(); err != nil {
		slog.Error("candidate.dashboard_aggregate_failed", "err", err, "user_id", userID)
		return CandidateDashboardAggregate{}, err
	}

	return CandidateDashboardAggregate{
		ProfileCompletion: profile.ProfileCompletion,
		Status:            status,
		IsVerified:        profile.VerificationStatus == "verified",
		Plan:              plan,
		Activity: CandidateActivity{
			ProfileViews:   int32(profileViews),
			ShortlistedBy:  int32(shortlistedBy),
			UnreadMessages: 0,
			Applications:   0,
		},
	}, nil
}

func isStale(updatedAt time.Time) bool {
	return time.Since(updatedAt) > 90*24*time.Hour
}

func planFromCategory(category string) *string {
	if category == "" || category == "none" {
		return nil
	}
	c := category
	return &c
}
