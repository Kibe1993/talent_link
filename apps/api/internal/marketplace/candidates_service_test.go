package marketplace

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type mockCandidateRepo struct {
	profile      CandidateProfile
	err          error
	byIDProfile  CandidateProfile
	byIDErr      error
	shortlisted  int64
	shortlistErr error
}

func (m *mockCandidateRepo) GetCandidateByUserID(_ context.Context, _ uuid.UUID) (CandidateProfile, error) {
	return m.profile, m.err
}

func (m *mockCandidateRepo) GetCandidateByID(_ context.Context, _ uuid.UUID) (CandidateProfile, error) {
	return m.byIDProfile, m.byIDErr
}

func (m *mockCandidateRepo) CountShortlistedForCandidate(_ context.Context, _ uuid.UUID) (int64, error) {
	return m.shortlisted, m.shortlistErr
}

type mockEntitlementReader struct {
	ent       EntitlementWithTier
	entErr    error
	unlocked  bool
	unlockErr error
}

func (m *mockEntitlementReader) GetActiveWithTier(_ context.Context, _ uuid.UUID) (EntitlementWithTier, error) {
	return m.ent, m.entErr
}

func (m *mockEntitlementReader) IsUnlocked(_ context.Context, _, _ uuid.UUID) (bool, error) {
	return m.unlocked, m.unlockErr
}

func TestCandidatesServiceGetByUserIDReturnsProfile(t *testing.T) {
	repo := &mockCandidateRepo{
		profile: CandidateProfile{ID: uuid.New(), Name: "Jane Doe"},
	}
	svc := NewCandidatesService(repo, &mockEventsReader{}, &mockEntitlementReader{})
	got, err := svc.GetByUserID(context.Background(), uuid.New())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.Name != "Jane Doe" {
		t.Fatalf("expected Jane Doe, got %s", got.Name)
	}
}

func TestCandidatesServiceGetByUserIDNotFound(t *testing.T) {
	repo := &mockCandidateRepo{err: ErrNotFound}
	svc := NewCandidatesService(repo, &mockEventsReader{}, &mockEntitlementReader{})
	_, err := svc.GetByUserID(context.Background(), uuid.New())
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}

func TestCandidatesServiceGetByUserIDPropagatesError(t *testing.T) {
	repo := &mockCandidateRepo{err: errors.New("connection refused")}
	svc := NewCandidatesService(repo, &mockEventsReader{}, &mockEntitlementReader{})
	_, err := svc.GetByUserID(context.Background(), uuid.New())
	if err == nil {
		t.Fatal("expected error to propagate")
	}
}

func TestCandidatesServiceGetByIDOwnerSeesAll(t *testing.T) {
	ownerID := uuid.New()
	profile := CandidateProfile{
		ID:                 uuid.New(),
		UserID:             ownerID,
		Name:               "Jane Doe",
		Phone:              "0700123456",
		Email:              "jane@example.com",
		ProfileStatus:      "published",
		VerificationStatus: "verified",
		Skills:             []string{"Go", "React"},
		Years:              5,
	}
	repo := &mockCandidateRepo{byIDProfile: profile}
	svc := NewCandidatesService(repo, &mockEventsReader{}, &mockEntitlementReader{})
	got, err := svc.GetByID(context.Background(), profile.ID, &ownerID, "candidate")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.Phone == nil || *got.Phone != "0700123456" {
		t.Fatalf("owner should see phone, got %v", got.Phone)
	}
	if got.Email == nil || *got.Email != "jane@example.com" {
		t.Fatalf("owner should see email, got %v", got.Email)
	}
	if got.Status == nil || *got.Status != "published" {
		t.Fatalf("owner should see status, got %v", got.Status)
	}
	if len(got.Skills) != 2 {
		t.Fatalf("owner should see all skills, got %v", got.Skills)
	}
}

func TestCandidatesServiceGetByIDAdminSeesAll(t *testing.T) {
	profile := CandidateProfile{
		ID:                 uuid.New(),
		UserID:             uuid.New(),
		Name:               "Jane Doe",
		Phone:              "0700123456",
		Email:              "jane@example.com",
		ProfileStatus:      "draft",
		VerificationStatus: "unverified",
	}
	repo := &mockCandidateRepo{byIDProfile: profile}
	svc := NewCandidatesService(repo, &mockEventsReader{}, &mockEntitlementReader{})
	got, err := svc.GetByID(context.Background(), profile.ID, &uuid.UUID{}, "admin")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.Phone == nil {
		t.Fatal("admin should see phone")
	}
	if got.Status == nil {
		t.Fatal("admin should see status")
	}
}

func TestCandidatesServiceGetByIDEmployerWithEntitlementAndUnlock(t *testing.T) {
	profile := CandidateProfile{
		ID:                 uuid.New(),
		UserID:             uuid.New(),
		Name:               "Jane Doe",
		Phone:              "0700123456",
		Email:              "jane@example.com",
		Skills:             []string{"Go", "React"},
		Years:              5,
		VerificationStatus: "verified",
	}
	repo := &mockCandidateRepo{byIDProfile: profile}
	ent := &mockEntitlementReader{
		ent:      EntitlementWithTier{Tier: "Silver", UnlockLimit: 20, UnlocksUsed: 1},
		unlocked: true,
	}
	svc := NewCandidatesService(repo, &mockEventsReader{}, ent)
	got, err := svc.GetByID(context.Background(), profile.ID, &uuid.UUID{}, "employer")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.Phone == nil || *got.Phone != "0700123456" {
		t.Fatalf("employer with unlock should see phone, got %v", got.Phone)
	}
	if got.Email == nil || *got.Email != "jane@example.com" {
		t.Fatalf("employer with unlock should see email, got %v", got.Email)
	}
	if len(got.Skills) != 2 {
		t.Fatalf("Silver employer should see skills, got %v", got.Skills)
	}
}

func TestCandidatesServiceGetByIDEmployerWithoutUnlock(t *testing.T) {
	profile := CandidateProfile{
		ID:     uuid.New(),
		UserID: uuid.New(),
		Name:   "Jane Doe",
		Phone:  "0700123456",
		Email:  "jane@example.com",
		Skills: []string{"Go"},
	}
	repo := &mockCandidateRepo{byIDProfile: profile}
	ent := &mockEntitlementReader{
		ent:      EntitlementWithTier{Tier: "Silver"},
		unlocked: false,
	}
	svc := NewCandidatesService(repo, &mockEventsReader{}, ent)
	got, err := svc.GetByID(context.Background(), profile.ID, &uuid.UUID{}, "employer")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.Phone != nil {
		t.Fatalf("employer without unlock should not see phone, got %v", *got.Phone)
	}
	if got.Email != nil {
		t.Fatalf("employer without unlock should not see email, got %v", *got.Email)
	}
}

func TestCandidatesServiceGetByIDBronzeTierGatesFields(t *testing.T) {
	profile := CandidateProfile{
		ID:     uuid.New(),
		UserID: uuid.New(),
		Name:   "Jane Doe",
		Phone:  "0700123456",
		Email:  "jane@example.com",
		Skills: []string{"Go", "React", "TypeScript"},
		Years:  7,
	}
	repo := &mockCandidateRepo{byIDProfile: profile}
	ent := &mockEntitlementReader{
		ent:      EntitlementWithTier{Tier: "Bronze", UnlockLimit: 5, UnlocksUsed: 1},
		unlocked: true,
	}
	svc := NewCandidatesService(repo, &mockEventsReader{}, ent)
	got, err := svc.GetByID(context.Background(), profile.ID, &uuid.UUID{}, "employer")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.Phone == nil {
		t.Fatal("Bronze employer with unlock should see phone")
	}
	if len(got.Skills) != 0 {
		t.Fatalf("Bronze employer should not see skills, got %v", got.Skills)
	}
	if got.ExperienceYears != 0 {
		t.Fatalf("Bronze employer should not see experience years, got %d", got.ExperienceYears)
	}
}

func TestCandidatesServiceGetByIDGoldTierSeesFull(t *testing.T) {
	profile := CandidateProfile{
		ID:     uuid.New(),
		UserID: uuid.New(),
		Name:   "Jane Doe",
		Phone:  "0700123456",
		Email:  "jane@example.com",
		Skills: []string{"Go", "React"},
		Years:  5,
	}
	repo := &mockCandidateRepo{byIDProfile: profile}
	ent := &mockEntitlementReader{
		ent:      EntitlementWithTier{Tier: "Gold", UnlockLimit: -1},
		unlocked: true,
	}
	svc := NewCandidatesService(repo, &mockEventsReader{}, ent)
	got, err := svc.GetByID(context.Background(), profile.ID, &uuid.UUID{}, "employer")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(got.Skills) != 2 {
		t.Fatalf("Gold employer should see all skills, got %v", got.Skills)
	}
	if got.ExperienceYears != 5 {
		t.Fatalf("Gold employer should see experience years, got %d", got.ExperienceYears)
	}
}

func TestCandidatesServiceGetByIDAnonymousSeesPublicOnly(t *testing.T) {
	profile := CandidateProfile{
		ID:     uuid.New(),
		UserID: uuid.New(),
		Name:   "Jane Doe",
		Phone:  "0700123456",
		Email:  "jane@example.com",
		Skills: []string{"Go"},
	}
	repo := &mockCandidateRepo{byIDProfile: profile}
	svc := NewCandidatesService(repo, &mockEventsReader{}, &mockEntitlementReader{})
	got, err := svc.GetByID(context.Background(), profile.ID, nil, "")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.Phone != nil {
		t.Fatal("anonymous should not see phone")
	}
	if got.Email != nil {
		t.Fatal("anonymous should not see email")
	}
	if got.Status != nil {
		t.Fatal("anonymous should not see status")
	}
}

func TestCandidatesServiceGetByIDEmployerNoEntitlement(t *testing.T) {
	profile := CandidateProfile{
		ID:     uuid.New(),
		UserID: uuid.New(),
		Name:   "Jane Doe",
		Phone:  "0700123456",
		Email:  "jane@example.com",
		Skills: []string{"Go"},
	}
	repo := &mockCandidateRepo{byIDProfile: profile}
	ent := &mockEntitlementReader{entErr: pgx.ErrNoRows}
	svc := NewCandidatesService(repo, &mockEventsReader{}, ent)
	got, err := svc.GetByID(context.Background(), profile.ID, &uuid.UUID{}, "employer")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.Phone != nil {
		t.Fatal("employer without entitlement should not see phone")
	}
}

func TestCandidatesServiceGetByIDNotFound(t *testing.T) {
	repo := &mockCandidateRepo{byIDErr: pgx.ErrNoRows}
	svc := NewCandidatesService(repo, &mockEventsReader{}, &mockEntitlementReader{})
	_, err := svc.GetByID(context.Background(), uuid.New(), nil, "")
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}

func TestCandidatesServiceGetDashboardAggregateRealCounts(t *testing.T) {
	profile := CandidateProfile{
		ID:                 uuid.New(),
		ProfileCompletion:  85,
		ProfileStatus:      "published",
		VerificationStatus: "verified",
		PremiumCategory:    "silver",
	}
	repo := &mockCandidateRepo{
		profile:     profile,
		shortlisted: 3,
	}
	events := &mockEventsReader{count: 12}
	svc := NewCandidatesService(repo, events, &mockEntitlementReader{})
	got, err := svc.GetDashboardAggregate(context.Background(), uuid.New())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.Activity.ProfileViews != 12 {
		t.Fatalf("expected 12 profile views, got %d", got.Activity.ProfileViews)
	}
	if got.Activity.ShortlistedBy != 3 {
		t.Fatalf("expected 3 shortlisted, got %d", got.Activity.ShortlistedBy)
	}
	if got.ProfileCompletion != 85 {
		t.Fatalf("expected 85 completion, got %d", got.ProfileCompletion)
	}
	if !got.IsVerified {
		t.Fatal("expected verified")
	}
	if got.Plan == nil || *got.Plan != "silver" {
		t.Fatalf("expected plan silver, got %v", got.Plan)
	}
}

func TestCandidatesServiceGetDashboardAggregateZeroCounts(t *testing.T) {
	profile := CandidateProfile{
		ID:            uuid.New(),
		ProfileStatus: "draft",
	}
	repo := &mockCandidateRepo{profile: profile}
	svc := NewCandidatesService(repo, &mockEventsReader{}, &mockEntitlementReader{})
	got, err := svc.GetDashboardAggregate(context.Background(), uuid.New())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.Activity.ProfileViews != 0 || got.Activity.ShortlistedBy != 0 {
		t.Fatalf("expected zero counts, got %+v", got.Activity)
	}
}

func TestCandidatesServiceGetDashboardAggregateStaleProfile(t *testing.T) {
	profile := CandidateProfile{
		ID:            uuid.New(),
		ProfileStatus: "published",
		UpdatedAt:     time.Now().Add(-100 * 24 * time.Hour),
	}
	repo := &mockCandidateRepo{profile: profile}
	svc := NewCandidatesService(repo, &mockEventsReader{}, &mockEntitlementReader{})
	got, err := svc.GetDashboardAggregate(context.Background(), uuid.New())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.Status != "hidden-inactivity" {
		t.Fatalf("expected hidden-inactivity, got %s", got.Status)
	}
}

func TestCandidatesServiceGetDashboardAggregateNotFound(t *testing.T) {
	repo := &mockCandidateRepo{err: pgx.ErrNoRows}
	svc := NewCandidatesService(repo, &mockEventsReader{}, &mockEntitlementReader{})
	_, err := svc.GetDashboardAggregate(context.Background(), uuid.New())
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}
