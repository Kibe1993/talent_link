package marketplace

import (
	"context"
	"encoding/json"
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
		ViewerID:    pgtype.UUID{Bytes: viewerID, Valid: true},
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
	return p.q.CountDistinctViewedCandidatesForEmployer(ctx, pgtype.UUID{Bytes: viewerID, Valid: true})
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
	if row.ExpiresAt.Valid {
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
	_, err := p.q.CheckAlreadyUnlocked(ctx, db.CheckAlreadyUnlockedParams{EmployerID: employerID, CandidateID: candidateID})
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
	rows, err := p.q.GetSearchTrends(ctx, db.GetSearchTrendsParams{EmployerID: employerID, Column2: trendParam(since)})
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
	rows, err := p.q.GetSaveTrends(ctx, db.GetSaveTrendsParams{EmployerID: employerID, Column2: trendParam(since)})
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
	rows, err := p.q.GetUnlockTrends(ctx, db.GetUnlockTrendsParams{EmployerID: employerID, Column2: trendParam(since)})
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
	unreadOnlyVal := false
	if unreadOnly != nil {
		unreadOnlyVal = *unreadOnly
	}
	rows, err := p.q.ListMessagesForCandidate(ctx, db.ListMessagesForCandidateParams{CandidateID: candidateID, Column2: unreadOnlyVal})
	if err != nil {
		return nil, err
	}
	return messageRowsFromCandidate(rows), nil
}

func (p *Postgres) ListMessagesForEmployer(ctx context.Context, employerID uuid.UUID, unreadOnly *bool) ([]MessageWithCounterpart, error) {
	unreadOnlyVal := false
	if unreadOnly != nil {
		unreadOnlyVal = *unreadOnly
	}
	rows, err := p.q.ListMessagesForEmployer(ctx, db.ListMessagesForEmployerParams{EmployerID: employerID, Column2: unreadOnlyVal})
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
	_, err := p.q.CheckCandidateUnlocked(ctx, db.CheckCandidateUnlockedParams{EmployerID: employerID, CandidateID: candidateID})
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
func (p *Postgres) CountCandidates(ctx context.Context) (int64, error) {
	return p.q.AdminCountCandidates(ctx)
}

func (p *Postgres) CountEmployers(ctx context.Context) (int64, error) {
	return p.q.AdminCountEmployers(ctx)
}

func (p *Postgres) CountPendingVerifications(ctx context.Context) (int64, error) {
	return p.q.AdminCountPendingVerifications(ctx)
}

func (p *Postgres) CountActivePackages(ctx context.Context) (int64, error) {
	return p.q.AdminCountActivePackages(ctx)
}

func (p *Postgres) SumRevenueCents(ctx context.Context) (int64, error) {
	return p.q.AdminSumRevenueCents(ctx)
}

func (p *Postgres) ListRecentActivity(ctx context.Context, limit int32) ([]AdminActivityEntry, error) {
	rows, err := p.q.AdminListRecentActivity(ctx, limit)
	if err != nil {
		return nil, err
	}
	items := make([]AdminActivityEntry, 0, len(rows))
	for _, row := range rows {
		items = append(items, auditLogEntryFromRow(row.ID, row.AdminID, row.ActionType, row.EntityType, row.EntityID, row.Details, row.CreatedAt, row.AdminEmail))
	}
	return items, nil
}

func (p *Postgres) ListCandidates(ctx context.Context, limit, offset int32) ([]AdminCandidateListItem, error) {
	rows, err := p.q.AdminListCandidates(ctx, db.AdminListCandidatesParams{Limit: limit, Offset: offset})
	if err != nil {
		return nil, err
	}
	items := make([]AdminCandidateListItem, 0, len(rows))
	for _, row := range rows {
		items = append(items, AdminCandidateListItem{
			ID:                 row.ID,
			FullName:           ptrString(row.Name),
			Headline:           ptrString(row.Headline),
			VerificationStatus: ptrString(row.VerificationStatus),
			AccountStatus:      row.Status,
			ProfileCompletion:  ptrInt32(row.ProfileCompletion),
			CreatedAt:          row.CreatedAt.Time,
		})
	}
	return items, nil
}

func (p *Postgres) CountCandidatesFiltered(ctx context.Context, search, verificationStatus, accountStatus string) (int64, error) {
	return p.q.AdminCountCandidatesFiltered(ctx, db.AdminCountCandidatesFilteredParams{
		Column1: search,
		Column2: verificationStatus,
		Column3: accountStatus,
	})
}

func (p *Postgres) GetCandidateDetail(ctx context.Context, id uuid.UUID) (AdminCandidateDetail, error) {
	row, err := p.q.AdminGetCandidateDetail(ctx, id)
	if err != nil {
		return AdminCandidateDetail{}, err
	}
	return AdminCandidateDetail{
		ID:                 row.ID,
		Email:              ptrString(row.Email),
		FullName:           ptrString(row.Name),
		Headline:           ptrString(row.Headline),
		Bio:                ptrString(row.Bio),
		VerificationStatus: ptrString(row.VerificationStatus),
		ProfileCompletion:  ptrInt32(row.ProfileCompletion),
		ProfileStatus:      ptrString(row.ProfileStatus),
		Phone:              ptrString(row.Phone),
		AccountStatus:      row.Status,
		CreatedAt:          row.CreatedAt.Time,
	}, nil
}

func (p *Postgres) UpdateUserStatus(ctx context.Context, id uuid.UUID, status string) error {
	_, err := p.q.AdminUpdateUserStatus(ctx, db.AdminUpdateUserStatusParams{ID: id, Status: status})
	return err
}

func (p *Postgres) ListEmployers(ctx context.Context, limit, offset int32) ([]AdminEmployerListItem, error) {
	rows, err := p.q.AdminListEmployers(ctx, db.AdminListEmployersParams{Limit: limit, Offset: offset})
	if err != nil {
		return nil, err
	}
	items := make([]AdminEmployerListItem, 0, len(rows))
	for _, row := range rows {
		items = append(items, AdminEmployerListItem{
			ID:            row.ID,
			Organization:  ptrString(row.Organization),
			ContactName:   ptrString(row.ContactName),
			AccountStatus: row.Status,
			CreatedAt:     row.CreatedAt.Time,
		})
	}
	return items, nil
}

func (p *Postgres) CountEmployersFiltered(ctx context.Context, search, accountStatus string) (int64, error) {
	return p.q.AdminCountEmployersFiltered(ctx, db.AdminCountEmployersFilteredParams{
		Column1: search,
		Column2: accountStatus,
	})
}

func (p *Postgres) GetEmployerDetail(ctx context.Context, id uuid.UUID) (AdminEmployerDetail, error) {
	row, err := p.q.AdminGetEmployerDetail(ctx, id)
	if err != nil {
		return AdminEmployerDetail{}, err
	}
	return AdminEmployerDetail{
		ID:            row.ID,
		Email:         ptrString(row.Email),
		Organization:  ptrString(row.Organization),
		ContactName:   ptrString(row.ContactName),
		About:         ptrString(row.About),
		AccountStatus: row.Status,
		CreatedAt:     row.CreatedAt.Time,
	}, nil
}

func (p *Postgres) ListVerificationsForQueue(ctx context.Context, limit, offset int32) ([]VerificationQueueEntry, error) {
	rows, err := p.q.AdminListVerificationsForQueue(ctx, db.AdminListVerificationsForQueueParams{Limit: limit, Offset: offset})
	if err != nil {
		return nil, err
	}
	items := make([]VerificationQueueEntry, 0, len(rows))
	for _, row := range rows {
		items = append(items, VerificationQueueEntry{
			ID:            row.ID,
			CandidateID:   row.CandidateID,
			DocumentType:  row.DocumentType,
			Status:        row.Status,
			CandidateName: row.CandidateName,
			CreatedAt:     row.CreatedAt.Time,
		})
	}
	return items, nil
}

func (p *Postgres) CountPendingVerificationsFiltered(ctx context.Context) (int64, error) {
	return p.q.AdminCountPendingVerificationsFiltered(ctx)
}

func (p *Postgres) ListPayments(ctx context.Context, statusFilter string, limit, offset int32) ([]AdminPaymentTransaction, error) {
	rows, err := p.q.AdminListPayments(ctx, db.AdminListPaymentsParams{Column1: statusFilter, Limit: limit, Offset: offset})
	if err != nil {
		return nil, err
	}
	items := make([]AdminPaymentTransaction, 0, len(rows))
	for _, row := range rows {
		var paidAt *time.Time
		if row.PaidAt.Valid {
			t := row.PaidAt.Time
			paidAt = &t
		}
		items = append(items, AdminPaymentTransaction{
			ID:           row.ID,
			EmployerID:   row.EmployerID,
			PackageID:    row.PackageID,
			Provider:     row.Provider,
			ProviderRef:  row.ProviderRef,
			Status:       translatePaymentStatus(row.Status),
			AmountCents:  row.AmountCents,
			Currency:     row.Currency,
			PaidAt:       paidAt,
			CreatedAt:    row.CreatedAt.Time,
			Organization: row.Organization,
			PackageName:  row.PackageName,
		})
	}
	return items, nil
}

func (p *Postgres) CountPaymentsFiltered(ctx context.Context, statusFilter string) (int64, error) {
	return p.q.AdminCountPaymentsFiltered(ctx, statusFilter)
}

func (p *Postgres) GetRevenueSummary(ctx context.Context) (RevenueSummary, error) {
	row, err := p.q.AdminGetRevenueSummary(ctx)
	if err != nil {
		return RevenueSummary{}, err
	}
	return RevenueSummary{
		TotalRevenueCents: row.TotalRevenueCents,
		TransactionCount:  row.TransactionCount,
		RefundTotalCents:  row.RefundTotalCents,
	}, nil
}

func (p *Postgres) ListAllPackages(ctx context.Context) ([]AdminPackage, error) {
	rows, err := p.q.AdminListAllPackages(ctx)
	if err != nil {
		return nil, err
	}
	items := make([]AdminPackage, 0, len(rows))
	for _, row := range rows {
		items = append(items, AdminPackage{
			ID:                 row.ID,
			Name:               row.Name,
			Description:        row.Description,
			PriceCents:         row.PriceCents,
			Currency:           row.Currency,
			AccessDurationDays: row.AccessDurationDays,
			ContactUnlockLimit: row.ContactUnlockLimit,
			PermittedFeatures:  row.PermittedFeatures,
			PackageType:        row.PackageType,
			Active:             row.Active,
			CreatedAt:          row.CreatedAt.Time,
			UpdatedAt:          row.UpdatedAt.Time,
		})
	}
	return items, nil
}

func (p *Postgres) CountActiveEntitlementsForPackage(ctx context.Context, packageID uuid.UUID) (int64, error) {
	return p.q.AdminCountActiveEntitlementsForPackage(ctx, pgtype.UUID{Bytes: packageID, Valid: true})
}

func (p *Postgres) ListCategories(ctx context.Context) ([]AdminCategory, error) {
	rows, err := p.q.AdminListCategories(ctx)
	if err != nil {
		return nil, err
	}
	items := make([]AdminCategory, 0, len(rows))
	for _, row := range rows {
		items = append(items, AdminCategory{
			ID:        row.ID,
			Name:      row.Name,
			Type:      row.Type,
			Active:    row.Active,
			CreatedAt: row.CreatedAt.Time,
			UpdatedAt: row.UpdatedAt.Time,
		})
	}
	return items, nil
}

func (p *Postgres) ListAuditLog(ctx context.Context, actionFilter string, limit, offset int32) ([]AuditLogEntry, error) {
	rows, err := p.q.AdminListAuditLog(ctx, db.AdminListAuditLogParams{Column1: actionFilter, Limit: limit, Offset: offset})
	if err != nil {
		return nil, err
	}
	items := make([]AuditLogEntry, 0, len(rows))
	for _, row := range rows {
		items = append(items, auditLogEntryFromRow(row.ID, row.AdminID, row.ActionType, row.EntityType, row.EntityID, row.Details, row.CreatedAt, row.AdminEmail))
	}
	return items, nil
}

func (p *Postgres) CountAuditLogFiltered(ctx context.Context, actionFilter string) (int64, error) {
	return p.q.AdminCountAuditLogFiltered(ctx, actionFilter)
}

func (p *Postgres) InsertAuditLog(ctx context.Context, adminID uuid.UUID, actionType, entityType string, entityID *uuid.UUID, details map[string]any) error {
	var entityIDVal pgtype.UUID
	if entityID != nil {
		entityIDVal = pgtype.UUID{Bytes: *entityID, Valid: true}
	}
	var detailsBytes []byte
	if details != nil {
		var err error
		detailsBytes, err = json.Marshal(details)
		if err != nil {
			return err
		}
	} else {
		detailsBytes = []byte("{}")
	}
	return p.q.InsertAuditLog(ctx, db.InsertAuditLogParams{
		AdminID:    adminID,
		ActionType: actionType,
		EntityType: entityType,
		EntityID:   entityIDVal,
		Details:    detailsBytes,
	})
}

func ptrString(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func ptrInt32(v *int32) int32 {
	if v == nil {
		return 0
	}
	return *v
}

func auditLogEntryFromRow(id, adminID uuid.UUID, actionType, entityType string, entityID pgtype.UUID, details []byte, createdAt pgtype.Timestamptz, adminEmail *string) AuditLogEntry {
	entry := AuditLogEntry{
		ID:         id,
		AdminID:    adminID,
		ActionType: actionType,
		EntityType: entityType,
		CreatedAt:  createdAt.Time,
		AdminEmail: ptrString(adminEmail),
	}
	if entityID.Valid {
		eid := uuid.UUID(entityID.Bytes)
		entry.EntityID = &eid
	}
	if len(details) > 0 {
		var m map[string]any
		if json.Unmarshal(details, &m) == nil {
			entry.Details = m
		}
	}
	if entry.Details == nil {
		entry.Details = map[string]any{}
	}
	return entry
}
