package marketplace

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	db "hrassistant/api/internal/db/sqlc"
)

var (
	ErrNoActiveEntitlement = errors.New("no active entitlement")
	ErrEntitlementExpired  = errors.New("entitlement expired")
	ErrUnlockLimitReached  = errors.New("unlock limit reached")
)

// Entitlement is the active entitlement record.
type Entitlement struct {
	ID          uuid.UUID
	EmployerID  uuid.UUID
	Status      string
	UnlocksUsed int32
	UnlockLimit int32
	ExpiresAt   time.Time
}

// UnlockResult is the response from a successful contact unlock.
type UnlockResult struct {
	CandidateID      uuid.UUID
	Phone            string
	Email            string
	UnlockedAt       time.Time
	UnlocksRemaining *int32
}

// UnlockedContact is one row in the unlocked contacts list.
type UnlockedContact struct {
	ID          uuid.UUID
	CandidateID uuid.UUID
	Name        string
	Headline    string
	Phone       string
	Email       string
	UnlockedAt  time.Time
}

// UsageMetrics computes remaining usage for an entitlement.
type UsageMetrics struct {
	UnlocksRemaining *int32
	DaysRemaining    int32
	ExpiresAt        time.Time
}

// EntitlementsService manages entitlements and atomic contact unlocks.
type EntitlementsService struct {
	pool *pgxpool.Pool
	q    *db.Queries
}

func NewEntitlementsService(pool *pgxpool.Pool, q *db.Queries) *EntitlementsService {
	return &EntitlementsService{pool: pool, q: q}
}

// GetActiveForEmployer returns the active entitlement for an employer.
func (s *EntitlementsService) GetActiveForEmployer(ctx context.Context, employerID uuid.UUID) (Entitlement, error) {
	row, err := s.q.GetActiveEntitlementForEmployer(ctx, employerID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return Entitlement{}, ErrNoActiveEntitlement
		}
		return Entitlement{}, err
	}
	expiresAt := time.Time{}
	if row.ExpiresAt.Valid {
		expiresAt = row.ExpiresAt.Time
	}
	return Entitlement{
		ID:          row.ID,
		EmployerID:  row.EmployerID,
		Status:      "active",
		UnlocksUsed: row.UnlocksUsed,
		UnlockLimit: row.UnlockLimit,
		ExpiresAt:   expiresAt,
	}, nil
}

// Unlock atomically unlocks a candidate's contact information.
// It uses SELECT FOR UPDATE in a transaction to prevent race conditions.
func (s *EntitlementsService) Unlock(ctx context.Context, employerID, candidateID uuid.UUID) (UnlockResult, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return UnlockResult{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	q := s.q.WithTx(tx)

	ent, err := q.GetActiveEntitlementForUpdate(ctx, employerID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return UnlockResult{}, ErrNoActiveEntitlement
		}
		return UnlockResult{}, err
	}

	if !ent.ExpiresAt.Valid || time.Now().After(ent.ExpiresAt.Time) {
		return UnlockResult{}, ErrEntitlementExpired
	}

	if ent.UnlockLimit != -1 && ent.UnlocksUsed >= ent.UnlockLimit {
		slog.Info("entitlement.unlock_blocked", "employer_id", employerID, "candidate_id", candidateID, "reason", "unlock_limit_reached", "unlocks_used", ent.UnlocksUsed, "unlock_limit", ent.UnlockLimit)
		return UnlockResult{}, ErrUnlockLimitReached
	}

	_, err = q.CheckAlreadyUnlocked(ctx, db.CheckAlreadyUnlockedParams{EmployerID: employerID, CandidateID: candidateID})
	if err == nil {
		contact, contactErr := q.GetCandidateContactByID(ctx, candidateID)
		if contactErr != nil {
			return UnlockResult{}, contactErr
		}
		remaining := computeRemaining(ent.UnlockLimit, ent.UnlocksUsed)
		slog.Info("entitlement.unlock_cached", "employer_id", employerID, "candidate_id", candidateID)
		return UnlockResult{
			CandidateID:      candidateID,
			Phone:            contact.Phone,
			Email:            contact.Email,
			UnlockedAt:       time.Now(),
			UnlocksRemaining: remaining,
		}, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return UnlockResult{}, err
	}

	unlocked, err := q.InsertUnlockedContactWithEntitlement(ctx, db.InsertUnlockedContactWithEntitlementParams{
		EmployerID:    employerID,
		CandidateID:   candidateID,
		EntitlementID: ent.ID,
	})
	if err != nil {
		return UnlockResult{}, err
	}

	if err := q.IncrementUnlocksUsedByID(ctx, ent.ID); err != nil {
		return UnlockResult{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return UnlockResult{}, err
	}

	contact, err := s.q.GetCandidateContactByID(ctx, candidateID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return UnlockResult{}, ErrNotFound
		}
		return UnlockResult{}, err
	}

	remaining := computeRemaining(ent.UnlockLimit, ent.UnlocksUsed+1)
	slog.Info("entitlement.unlock", "employer_id", employerID, "candidate_id", candidateID, "unlocks_remaining", remaining)
	return UnlockResult{
		CandidateID:      candidateID,
		Phone:            contact.Phone,
		Email:            contact.Email,
		UnlockedAt:       unlocked.UnlockedAt.Time,
		UnlocksRemaining: remaining,
	}, nil
}

// ListUnlocked returns all unlocked contacts for an employer.
func (s *EntitlementsService) ListUnlocked(ctx context.Context, employerID uuid.UUID) ([]UnlockedContact, error) {
	rows, err := s.q.ListUnlockedContactsForEmployer(ctx, employerID)
	if err != nil {
		return nil, err
	}
	items := make([]UnlockedContact, 0, len(rows))
	for _, row := range rows {
		items = append(items, UnlockedContact{
			ID:          row.ID,
			CandidateID: row.CandidateID,
			Name:        row.Name,
			Headline:    row.Headline,
			Phone:       row.Phone,
			Email:       row.Email,
			UnlockedAt:  row.UnlockedAt.Time,
		})
	}
	return items, nil
}

// GetUsageMetrics computes remaining usage for an entitlement.
func (s *EntitlementsService) GetUsageMetrics(ctx context.Context, ent Entitlement) UsageMetrics {
	remaining := computeRemaining(ent.UnlockLimit, ent.UnlocksUsed)
	daysRemaining := int32(0)
	if ent.ExpiresAt.After(time.Now()) {
		daysRemaining = int32(ent.ExpiresAt.Sub(time.Now()).Hours() / 24)
	}
	return UsageMetrics{
		UnlocksRemaining: remaining,
		DaysRemaining:    daysRemaining,
		ExpiresAt:        ent.ExpiresAt,
	}
}

func computeRemaining(unlockLimit, unlocksUsed int32) *int32 {
	if unlockLimit == -1 {
		return nil
	}
	remaining := unlockLimit - unlocksUsed
	if remaining < 0 {
		remaining = 0
	}
	return &remaining
}
