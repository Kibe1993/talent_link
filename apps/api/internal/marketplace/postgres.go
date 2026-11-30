package marketplace

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	db "hrassistant/api/internal/db/sqlc"
)

// Postgres implements the marketplace repositories over sqlc queries.
type Postgres struct {
	q *db.Queries
}

func NewPostgres(q *db.Queries) *Postgres {
	return &Postgres{q: q}
}

func (p *Postgres) ListActive(ctx context.Context) ([]Package, error) {
	rows, err := p.q.ListActivePackages(ctx)
	if err != nil {
		return nil, err
	}
	packages := make([]Package, 0, len(rows))
	for _, row := range rows {
		packages = append(packages, Package{
			ID:                 row.ID.String(),
			Name:               row.Name,
			Tier:               tierFromName(row.Name),
			PackageType:        row.PackageType,
			PriceCents:         row.PriceCents,
			Currency:           row.Currency,
			DurationDays:       row.AccessDurationDays,
			ContactUnlockLimit: row.ContactUnlockLimit,
			Features:           row.PermittedFeatures,
			Active:             row.Active,
			CreatedAt:          row.CreatedAt.Time,
			UpdatedAt:          row.UpdatedAt.Time,
		})
	}
	return packages, nil
}

func (p *Postgres) GetEmployerByUserID(ctx context.Context, userID uuid.UUID) (EmployerProfile, error) {
	row, err := p.q.GetEmployerProfileByUserID(ctx, userID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return EmployerProfile{}, ErrNotFound
		}
		return EmployerProfile{}, err
	}
	return EmployerProfile{
		ID:               row.ID,
		UserID:           row.UserID,
		Organization:     row.Organization,
		About:            row.About,
		BusinessEmail:    row.BusinessEmail,
		ContactName:      row.ContactName,
		ContactTitle:     row.ContactTitle,
		ContactPhone:     row.ContactPhone,
		BusinessLocation: row.BusinessLocation,
		Website:          row.Website,
		AccountStatus:    row.AccountStatus,
		CreatedAt:        row.CreatedAt.Time,
		UpdatedAt:        row.UpdatedAt.Time,
	}, nil
}
func (p *Postgres) GetCandidateByUserID(ctx context.Context, userID uuid.UUID) (CandidateProfile, error) {
	row, err := p.q.GetCandidateProfileByUserID(ctx, userID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CandidateProfile{}, ErrNotFound
		}
		return CandidateProfile{}, err
	}
	return candidateProfileFromRow(row), nil
}
func (p *Postgres) InsertProfileView(ctx context.Context, candidateID, viewerID uuid.UUID, viewerRole string) error {
	return p.q.InsertProfileView(ctx, db.InsertProfileViewParams{
		CandidateID: candidateID,
		ViewerID:    viewerID,
		ViewerRole:  viewerRole,
	})
}

func (p *Postgres) InsertSearchEvent(ctx context.Context, employerID uuid.UUID, query string, filters []byte, resultCount int32) error {
	return p.q.InsertSearchEvent(ctx, db.InsertSearchEventParams{
		EmployerID:  employerID,
		Query:       query,
		Filters:     filters,
		ResultCount: resultCount,
	})
}

func (p *Postgres) CountProfileViewsForCandidate(ctx context.Context, candidateID uuid.UUID) (int64, error) {
	return p.q.CountProfileViewsForCandidate(ctx, candidateID)
}

func (p *Postgres) CountDistinctViewedCandidatesForEmployer(ctx context.Context, viewerID uuid.UUID) (int64, error) {
	return p.q.CountDistinctViewedCandidatesForEmployer(ctx, viewerID)
}

func (p *Postgres) CountEmployerSearches(ctx context.Context, employerID uuid.UUID) (int64, error) {
	return p.q.CountEmployerSearches(ctx, employerID)
}
func (p *Postgres) GetCandidateByID(ctx context.Context, id uuid.UUID) (CandidateProfile, error) {
	row, err := p.q.GetCandidateProfileByID(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CandidateProfile{}, ErrNotFound
		}
		return CandidateProfile{}, err
	}
	return candidateProfileFromRow(row), nil
}

func (p *Postgres) CountShortlistedForCandidate(ctx context.Context, candidateID uuid.UUID) (int64, error) {
	return p.q.CountShortlistedForCandidate(ctx, candidateID)
}

func (p *Postgres) GetActiveWithTier(ctx context.Context, employerID uuid.UUID) (EntitlementWithTier, error) {
	row, err := p.q.GetActiveEntitlementWithTier(ctx, employerID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return EntitlementWithTier{}, ErrNoActiveEntitlement
		}
		return EntitlementWithTier{}, err
	}
	expiresAt := time.Time{}
	if row.ExpiresAt != nil && row.ExpiresAt.Valid {
		expiresAt = row.ExpiresAt.Time
	}
	return EntitlementWithTier{
		Tier:        row.Tier,
		UnlocksUsed: row.UnlocksUsed,
		UnlockLimit: row.UnlockLimit,
		ExpiresAt:   expiresAt,
	}, nil
}

func (p *Postgres) IsUnlocked(ctx context.Context, employerID, candidateID uuid.UUID) (bool, error) {
	_, err := p.q.CheckAlreadyUnlocked(ctx, employerID, candidateID)
	if err == nil {
		return true, nil
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	return false, err
}

func (p *Postgres) CountSavedCandidates(ctx context.Context, employerID uuid.UUID) (int64, error) {
	return p.q.CountSavedCandidates(ctx, employerID)
}

func (p *Postgres) CountUnlockedContacts(ctx context.Context, employerID uuid.UUID) (int64, error) {
	return p.q.CountUnlockedContacts(ctx, employerID)
}

func (p *Postgres) GetRecentPayments(ctx context.Context, employerID uuid.UUID) ([]PaymentSummary, error) {
	rows, err := p.q.GetRecentPayments(ctx, employerID)
	if err != nil {
		return nil, err
	}
	payments := make([]PaymentSummary, 0, len(rows))
	for _, row := range rows {
		payments = append(payments, PaymentSummary{
			ID:          row.ID.String(),
			AmountCents: row.AmountCents,
			Status:      row.Status,
			CreatedAt:   row.CreatedAt.Time,
		})
	}
	return payments, nil
}

func (p *Postgres) GetSearchTrends(ctx context.Context, employerID uuid.UUID, since *pgtype.Timestamptz) ([]TrendPoint, error) {
	rows, err := p.q.GetSearchTrends(ctx, db.GetSearchTrendsParams{EmployerID: employerID, Day: trendParam(since)})
	if err != nil {
		return nil, err
	}
	points := make([]TrendPoint, 0, len(rows))
	for _, row := range rows {
		points = append(points, TrendPoint{Date: formatDate(row.Day), Count: int32(row.Count)})
	}
	return points, nil
}

func (p *Postgres) GetSaveTrends(ctx context.Context, employerID uuid.UUID, since *pgtype.Timestamptz) ([]TrendPoint, error) {
	rows, err := p.q.GetSaveTrends(ctx, db.GetSaveTrendsParams{EmployerID: employerID, Day: trendParam(since)})
	if err != nil {
		return nil, err
	}
	points := make([]TrendPoint, 0, len(rows))
	for _, row := range rows {
		points = append(points, TrendPoint{Date: formatDate(row.Day), Count: int32(row.Count)})
	}
	return points, nil
}

func (p *Postgres) GetUnlockTrends(ctx context.Context, employerID uuid.UUID, since *pgtype.Timestamptz) ([]TrendPoint, error) {
	rows, err := p.q.GetUnlockTrends(ctx, db.GetUnlockTrendsParams{EmployerID: employerID, Day: trendParam(since)})
	if err != nil {
		return nil, err
	}
	points := make([]TrendPoint, 0, len(rows))
	for _, row := range rows {
		points = append(points, TrendPoint{Date: formatDate(row.Day), Count: int32(row.Count)})
	}
	return points, nil
}

func trendParam(since *pgtype.Timestamptz) pgtype.Timestamptz {
	if since == nil {
		return pgtype.Timestamptz{Valid: false}
	}
	return *since
}

func formatDate(d pgtype.Date) string {
	if !d.Valid {
		return ""
	}
	return d.Time.Format("2006-01-02")
}

func candidateProfileFromRow(row db.CandidateProfile) CandidateProfile {
	return CandidateProfile{
		ID:                 row.ID,
		UserID:             row.UserID,
		Name:               row.Name,
		Headline:           row.Headline,
		Field:              row.Field,
		Years:              row.Years,
		Bio:                row.Bio,
		Skills:             row.Skills,
		Phone:              row.Phone,
		Email:              row.Email,
		ProfileStatus:      row.ProfileStatus,
		Visibility:         row.Visibility,
		VerificationStatus: row.VerificationStatus,
		PremiumCategory:    row.PremiumCategory,
		ProfileCompletion:  row.ProfileCompletion,
		CreatedAt:          row.CreatedAt.Time,
		UpdatedAt:          row.UpdatedAt.Time,
	}
}
func (p *Postgres) InsertMessage(ctx context.Context, employerID, candidateID uuid.UUID, senderRole, subject, body string) (Message, error) {
	row, err := p.q.InsertMessage(ctx, db.InsertMessageParams{
		EmployerID:  employerID,
		CandidateID: candidateID,
		SenderRole:  senderRole,
		Subject:     subject,
		Body:        body,
	})
	if err != nil {
		return Message{}, err
	}
	return Message{
		ID:          row.ID,
		EmployerID:  row.EmployerID,
		CandidateID: row.CandidateID,
		SenderRole:  row.SenderRole,
		Subject:     row.Subject,
		Body:        row.Body,
		Read:        row.Read,
		CreatedAt:   row.CreatedAt.Time,
	}, nil
}

func (p *Postgres) ListMessagesForCandidate(ctx context.Context, candidateID uuid.UUID, unreadOnly *bool) ([]MessageWithCounterpart, error) {
	rows, err := p.q.ListMessagesForCandidate(ctx, db.ListMessagesForCandidateParams{CandidateID: candidateID, UnreadOnly: unreadOnly})
	if err != nil {
		return nil, err
	}
	return messageRowsFromCandidate(rows), nil
}

func (p *Postgres) ListMessagesForEmployer(ctx context.Context, employerID uuid.UUID, unreadOnly *bool) ([]MessageWithCounterpart, error) {
	rows, err := p.q.ListMessagesForEmployer(ctx, db.ListMessagesForEmployerParams{EmployerID: employerID, UnreadOnly: unreadOnly})
	if err != nil {
		return nil, err
	}
	items := make([]MessageWithCounterpart, 0, len(rows))
	for _, row := range rows {
		items = append(items, MessageWithCounterpart{
			Message: Message{
				ID:          row.ID,
				EmployerID:  row.EmployerID,
				CandidateID: row.CandidateID,
				SenderRole:  row.SenderRole,
				Subject:     row.Subject,
				Body:        row.Body,
				Read:        row.Read,
				CreatedAt:   row.CreatedAt.Time,
			},
			CounterpartName: row.CandidateName,
		})
	}
	return items, nil
}

func (p *Postgres) CountUnreadForCandidate(ctx context.Context, candidateID uuid.UUID) (int64, error) {
	return p.q.CountUnreadForCandidate(ctx, candidateID)
}

func (p *Postgres) CountUnreadForEmployer(ctx context.Context, employerID uuid.UUID) (int64, error) {
	return p.q.CountUnreadForEmployer(ctx, employerID)
}

func (p *Postgres) GetMessageByID(ctx context.Context, id uuid.UUID) (Message, error) {
	row, err := p.q.GetMessageByID(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return Message{}, ErrNotFound
		}
		return Message{}, err
	}
	return Message{
		ID:          row.ID,
		EmployerID:  row.EmployerID,
		CandidateID: row.CandidateID,
		SenderRole:  row.SenderRole,
		Subject:     row.Subject,
		Body:        row.Body,
		Read:        row.Read,
		CreatedAt:   row.CreatedAt.Time,
	}, nil
}

func (p *Postgres) MarkMessageAsRead(ctx context.Context, id uuid.UUID) error {
	return p.q.MarkMessageAsRead(ctx, id)
}

func (p *Postgres) CheckCandidateUnlocked(ctx context.Context, employerID, candidateID uuid.UUID) (bool, error) {
	_, err := p.q.CheckCandidateUnlocked(ctx, employerID, candidateID)
	if err == nil {
		return true, nil
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	return false, err
}

func messageRowsFromCandidate(rows []db.ListMessagesForCandidateRow) []MessageWithCounterpart {
	items := make([]MessageWithCounterpart, 0, len(rows))
	for _, row := range rows {
		items = append(items, MessageWithCounterpart{
			Message: Message{
				ID:          row.ID,
				EmployerID:  row.EmployerID,
				CandidateID: row.CandidateID,
				SenderRole:  row.SenderRole,
				Subject:     row.Subject,
				Body:        row.Body,
				Read:        row.Read,
				CreatedAt:   row.CreatedAt.Time,
			},
			CounterpartName: row.EmployerName,
		})
	}
	return items
}
