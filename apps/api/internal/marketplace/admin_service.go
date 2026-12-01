package marketplace

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/sync/errgroup"

	db "hrassistant/api/internal/db/sqlc"
)

type AdminStats struct {
	TotalCandidates      int64
	TotalEmployers       int64
	PendingVerifications int64
	ActivePackages       int64
	RevenueCents         int64
}

type AdminCandidateListItem struct {
	ID                 uuid.UUID
	FullName           string
	Headline           string
	VerificationStatus string
	AccountStatus      string
	ProfileCompletion  int32
	CreatedAt          time.Time
}

type AdminCandidateDetail struct {
	ID                 uuid.UUID
	Email              string
	FullName           string
	Headline           string
	Bio                string
	VerificationStatus string
	ProfileCompletion  int32
	ProfileStatus      string
	Phone              string
	AccountStatus      string
	CreatedAt          time.Time
}

type AdminEmployerListItem struct {
	ID            uuid.UUID
	Organization  string
	ContactName   string
	AccountStatus string
	CreatedAt     time.Time
}

type AdminEmployerDetail struct {
	ID            uuid.UUID
	Email         string
	Organization  string
	ContactName   string
	About         string
	AccountStatus string
	CreatedAt     time.Time
}

type VerificationQueueEntry struct {
	ID            uuid.UUID
	CandidateID   uuid.UUID
	DocumentType  string
	Status        string
	CandidateName string
	CreatedAt     time.Time
}

type VerificationRecord struct {
	ID                     uuid.UUID
	CandidateID            uuid.UUID
	DocumentType           string
	Status                 string
	ReviewerID             *uuid.UUID
	ReviewNotes            string
	PremiumCategoryAwarded *string
	StorageKey             *string
	CreatedAt              time.Time
	UpdatedAt              time.Time
}

type AdminPaymentTransaction struct {
	ID           uuid.UUID
	EmployerID   uuid.UUID
	PackageID    uuid.UUID
	Provider     string
	ProviderRef  string
	Status       string
	AmountCents  int32
	Currency     string
	PaidAt       *time.Time
	CreatedAt    time.Time
	Organization string
	PackageName  string
}

type RevenueSummary struct {
	TotalRevenueCents int64
	TransactionCount  int64
	RefundTotalCents  int64
}

type AdminPackage struct {
	ID                 uuid.UUID
	Name               string
	Description        string
	PriceCents         int32
	Currency           string
	AccessDurationDays int32
	ContactUnlockLimit int32
	PermittedFeatures  []string
	PackageType        string
	Active             bool
	CreatedAt          time.Time
	UpdatedAt          time.Time
}

type AdminCategory struct {
	ID        uuid.UUID
	Name      string
	Type      string
	Active    bool
	CreatedAt time.Time
	UpdatedAt time.Time
}

type AuditLogEntry struct {
	ID         uuid.UUID
	AdminID    uuid.UUID
	ActionType string
	EntityType string
	EntityID   *uuid.UUID
	Details    map[string]any
	CreatedAt  time.Time
	AdminEmail string
}

type AdminActivityEntry = AuditLogEntry

type AdminRepository interface {
	CountCandidates(ctx context.Context) (int64, error)
	CountEmployers(ctx context.Context) (int64, error)
	CountPendingVerifications(ctx context.Context) (int64, error)
	CountActivePackages(ctx context.Context) (int64, error)
	SumRevenueCents(ctx context.Context) (int64, error)
	ListRecentActivity(ctx context.Context, limit int32) ([]AdminActivityEntry, error)

	ListCandidates(ctx context.Context, limit, offset int32) ([]AdminCandidateListItem, error)
	CountCandidatesFiltered(ctx context.Context, search, verificationStatus, accountStatus string) (int64, error)
	GetCandidateDetail(ctx context.Context, id uuid.UUID) (AdminCandidateDetail, error)
	UpdateUserStatus(ctx context.Context, id uuid.UUID, status string) error

	ListEmployers(ctx context.Context, limit, offset int32) ([]AdminEmployerListItem, error)
	CountEmployersFiltered(ctx context.Context, search, accountStatus string) (int64, error)
	GetEmployerDetail(ctx context.Context, id uuid.UUID) (AdminEmployerDetail, error)

	ListVerificationsForQueue(ctx context.Context, limit, offset int32) ([]VerificationQueueEntry, error)
	CountPendingVerificationsFiltered(ctx context.Context) (int64, error)

	ListPayments(ctx context.Context, statusFilter string, limit, offset int32) ([]AdminPaymentTransaction, error)
	CountPaymentsFiltered(ctx context.Context, statusFilter string) (int64, error)
	GetRevenueSummary(ctx context.Context) (RevenueSummary, error)

	ListAllPackages(ctx context.Context) ([]AdminPackage, error)
	CountActiveEntitlementsForPackage(ctx context.Context, packageID uuid.UUID) (int64, error)

	ListCategories(ctx context.Context) ([]AdminCategory, error)

	ListAuditLog(ctx context.Context, actionFilter string, limit, offset int32) ([]AuditLogEntry, error)
	CountAuditLogFiltered(ctx context.Context, actionFilter string) (int64, error)
}

type AuditWriter interface {
	InsertAuditLog(ctx context.Context, adminID uuid.UUID, actionType, entityType string, entityID *uuid.UUID, details map[string]any) error
}

type AdminService struct {
	pool  *pgxpool.Pool
	q     *db.Queries
	repo  AdminRepository
	audit AuditWriter
}

func NewAdminService(pool *pgxpool.Pool, q *db.Queries, repo AdminRepository, audit AuditWriter) *AdminService {
	return &AdminService{pool: pool, q: q, repo: repo, audit: audit}
}

func (s *AdminService) GetStats(ctx context.Context) (AdminStats, error) {
	g, gctx := errgroup.WithContext(ctx)
	var candidates, employers, pendingVerif, activePkgs, revenue int64

	g.Go(func() error {
		v, err := s.repo.CountCandidates(gctx)
		candidates = v
		return err
	})
	g.Go(func() error {
		v, err := s.repo.CountEmployers(gctx)
		employers = v
		return err
	})
	g.Go(func() error {
		v, err := s.repo.CountPendingVerifications(gctx)
		pendingVerif = v
		return err
	})
	g.Go(func() error {
		v, err := s.repo.CountActivePackages(gctx)
		activePkgs = v
		return err
	})
	g.Go(func() error {
		v, err := s.repo.SumRevenueCents(gctx)
		revenue = v
		return err
	})

	if err := g.Wait(); err != nil {
		return AdminStats{}, err
	}
	return AdminStats{
		TotalCandidates:      candidates,
		TotalEmployers:       employers,
		PendingVerifications: pendingVerif,
		ActivePackages:       activePkgs,
		RevenueCents:         revenue,
	}, nil
}

func (s *AdminService) ListRecentActivity(ctx context.Context) ([]AdminActivityEntry, error) {
	return s.repo.ListRecentActivity(ctx, 10)
}

func (s *AdminService) ListCandidates(ctx context.Context, search, verificationStatus, accountStatus string, limit, offset int32) ([]AdminCandidateListItem, int64, error) {
	items, err := s.repo.ListCandidates(ctx, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	total, err := s.repo.CountCandidatesFiltered(ctx, search, verificationStatus, accountStatus)
	if err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

func (s *AdminService) GetCandidateDetail(ctx context.Context, id uuid.UUID) (AdminCandidateDetail, error) {
	detail, err := s.repo.GetCandidateDetail(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return AdminCandidateDetail{}, ErrNotFound
		}
		return AdminCandidateDetail{}, err
	}
	return detail, nil
}

func (s *AdminService) VerifyCandidate(ctx context.Context, adminID, candidateID uuid.UUID) (AdminCandidateDetail, error) {
	return s.updateCandidateVerification(ctx, adminID, candidateID, "verified", "candidate.verify", nil)
}

func (s *AdminService) SuspendCandidate(ctx context.Context, adminID, candidateID uuid.UUID) error {
	return s.updateUserStatusWithAudit(ctx, adminID, candidateID, "suspended", "candidate.suspend", "candidate", nil)
}

func (s *AdminService) ActivateCandidate(ctx context.Context, adminID, candidateID uuid.UUID) error {
	return s.updateUserStatusWithAudit(ctx, adminID, candidateID, "active", "candidate.activate", "candidate", nil)
}

func (s *AdminService) DeleteCandidate(ctx context.Context, adminID, candidateID uuid.UUID) error {
	return s.updateUserStatusWithAudit(ctx, adminID, candidateID, "deleted", "candidate.delete", "candidate", nil)
}

func (s *AdminService) updateCandidateVerification(ctx context.Context, adminID, candidateID uuid.UUID, status, actionType string, details map[string]any) (AdminCandidateDetail, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return AdminCandidateDetail{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	q := db.New(tx)
	_, err = q.UpdateCandidateProfileStatus(ctx, db.UpdateCandidateProfileStatusParams{
		ID:                 candidateID,
		ProfileStatus:      "published",
		VerificationStatus: status,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return AdminCandidateDetail{}, ErrNotFound
		}
		return AdminCandidateDetail{}, err
	}

	if err := insertAuditLogTx(ctx, q, adminID, actionType, "candidate", &candidateID, details); err != nil {
		return AdminCandidateDetail{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return AdminCandidateDetail{}, err
	}

	return s.GetCandidateDetail(ctx, candidateID)
}

func (s *AdminService) updateUserStatusWithAudit(ctx context.Context, adminID, userID uuid.UUID, status, actionType, entityType string, details map[string]any) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	q := db.New(tx)
	_, err = q.AdminUpdateUserStatus(ctx, db.AdminUpdateUserStatusParams{ID: userID, Status: status})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		return err
	}

	if err := insertAuditLogTx(ctx, q, adminID, actionType, entityType, &userID, details); err != nil {
		return err
	}

	return tx.Commit(ctx)
}

func (s *AdminService) ListEmployers(ctx context.Context, search, accountStatus string, limit, offset int32) ([]AdminEmployerListItem, int64, error) {
	items, err := s.repo.ListEmployers(ctx, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	total, err := s.repo.CountEmployersFiltered(ctx, search, accountStatus)
	if err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

func (s *AdminService) GetEmployerDetail(ctx context.Context, id uuid.UUID) (AdminEmployerDetail, error) {
	detail, err := s.repo.GetEmployerDetail(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return AdminEmployerDetail{}, ErrNotFound
		}
		return AdminEmployerDetail{}, err
	}
	return detail, nil
}

func (s *AdminService) SuspendEmployer(ctx context.Context, adminID, employerID uuid.UUID) error {
	if adminID == employerID {
		return ErrCannotSuspendSelf
	}
	return s.updateUserStatusWithAudit(ctx, adminID, employerID, "suspended", "employer.suspend", "employer", nil)
}

func (s *AdminService) ActivateEmployer(ctx context.Context, adminID, employerID uuid.UUID) error {
	return s.updateUserStatusWithAudit(ctx, adminID, employerID, "active", "employer.activate", "employer", nil)
}

func (s *AdminService) ListVerificationQueue(ctx context.Context, limit, offset int32) ([]VerificationQueueEntry, int64, error) {
	items, err := s.repo.ListVerificationsForQueue(ctx, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	total, err := s.repo.CountPendingVerificationsFiltered(ctx)
	if err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

func (s *AdminService) DecideVerification(ctx context.Context, adminID, verificationID uuid.UUID, decision, reason string) (VerificationRecord, error) {
	if decision != "approved" && decision != "rejected" {
		return VerificationRecord{}, ErrValidation
	}
	if decision == "rejected" && reason == "" {
		return VerificationRecord{}, ErrReasonRequired
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return VerificationRecord{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	q := db.New(tx)
	reviewerID := pgtype.UUID{Bytes: adminID, Valid: true}
	verifStatus := "approved"
	if decision == "rejected" {
		verifStatus = "rejected"
	}

	row, err := q.AdminReviewVerification(ctx, db.AdminReviewVerificationParams{
		ID:          verificationID,
		Status:      verifStatus,
		ReviewerID:  reviewerID,
		ReviewNotes: reason,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return VerificationRecord{}, ErrAlreadyProcessed
		}
		return VerificationRecord{}, err
	}

	candidateVerificationStatus := "verified"
	if decision == "rejected" {
		candidateVerificationStatus = "rejected"
	}
	_, err = q.UpdateCandidateProfileStatus(ctx, db.UpdateCandidateProfileStatusParams{
		ID:                 row.CandidateID,
		ProfileStatus:      "published",
		VerificationStatus: candidateVerificationStatus,
	})
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return VerificationRecord{}, err
	}

	details := map[string]any{}
	if reason != "" {
		details["reason"] = reason
	}
	actionType := "verification.approved"
	if decision == "rejected" {
		actionType = "verification.rejected"
	}
	if err := insertAuditLogTx(ctx, q, adminID, actionType, "verification", &verificationID, details); err != nil {
		return VerificationRecord{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return VerificationRecord{}, err
	}

	return verificationRecordFromRow(row), nil
}

func (s *AdminService) ListPayments(ctx context.Context, statusFilter string, limit, offset int32) ([]AdminPaymentTransaction, int64, error) {
	items, err := s.repo.ListPayments(ctx, statusFilter, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	total, err := s.repo.CountPaymentsFiltered(ctx, statusFilter)
	if err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

func (s *AdminService) GetRevenueSummary(ctx context.Context) (RevenueSummary, error) {
	return s.repo.GetRevenueSummary(ctx)
}

func (s *AdminService) RefundPayment(ctx context.Context, adminID, paymentID uuid.UUID, reason string) (AdminPaymentTransaction, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return AdminPaymentTransaction{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	q := db.New(tx)
	payment, err := q.AdminRefundPayment(ctx, paymentID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return AdminPaymentTransaction{}, ErrNotRefundable
		}
		return AdminPaymentTransaction{}, err
	}

	details := map[string]any{
		"amount_cents": payment.AmountCents,
		"reason":       reason,
	}
	if err := insertAuditLogTx(ctx, q, adminID, "payment.refund", "payment", &paymentID, details); err != nil {
		return AdminPaymentTransaction{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return AdminPaymentTransaction{}, err
	}

	slog.Info("admin.payment.refund", "payment_id", paymentID, "admin_id", adminID, "amount_cents", payment.AmountCents)
	return AdminPaymentTransaction{
		ID:          payment.ID,
		EmployerID:  payment.EmployerID,
		PackageID:   payment.PackageID,
		Provider:    payment.Provider,
		ProviderRef: payment.ProviderRef,
		Status:      translatePaymentStatus(payment.Status),
		AmountCents: payment.AmountCents,
		Currency:    payment.Currency,
		CreatedAt:   payment.CreatedAt.Time,
	}, nil
}

func (s *AdminService) ListAllPackages(ctx context.Context) ([]AdminPackage, error) {
	return s.repo.ListAllPackages(ctx)
}

func (s *AdminService) CreatePackage(ctx context.Context, adminID uuid.UUID, pkg AdminPackage) (AdminPackage, error) {
	if pkg.Name == "" || pkg.PriceCents < 0 || pkg.AccessDurationDays <= 0 || pkg.ContactUnlockLimit < 0 {
		return AdminPackage{}, ErrValidation
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return AdminPackage{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	q := db.New(tx)
	row, err := q.AdminCreatePackage(ctx, db.AdminCreatePackageParams{
		Name:               pkg.Name,
		Description:        pkg.Description,
		PriceCents:         pkg.PriceCents,
		Currency:           pkg.Currency,
		AccessDurationDays: pkg.AccessDurationDays,
		ContactUnlockLimit: pkg.ContactUnlockLimit,
		PermittedFeatures:  pkg.PermittedFeatures,
		PackageType:        pkg.PackageType,
	})
	if err != nil {
		return AdminPackage{}, err
	}

	if err := insertAuditLogTx(ctx, q, adminID, "package.create", "package", &row.ID, nil); err != nil {
		return AdminPackage{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return AdminPackage{}, err
	}

	return AdminPackage{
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
	}, nil
}

func (s *AdminService) UpdatePackage(ctx context.Context, adminID, packageID uuid.UUID, pkg AdminPackage) (AdminPackage, error) {
	if pkg.Name == "" || pkg.PriceCents < 0 || pkg.AccessDurationDays <= 0 || pkg.ContactUnlockLimit < 0 {
		return AdminPackage{}, ErrValidation
	}

	activeCount, err := s.repo.CountActiveEntitlementsForPackage(ctx, packageID)
	if err != nil {
		return AdminPackage{}, err
	}
	if activeCount > 0 {
		return AdminPackage{}, ErrTierChangeBlocked
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return AdminPackage{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	q := db.New(tx)
	row, err := q.AdminUpdatePackage(ctx, db.AdminUpdatePackageParams{
		ID:                 packageID,
		Name:               pkg.Name,
		Description:        pkg.Description,
		PriceCents:         pkg.PriceCents,
		AccessDurationDays: pkg.AccessDurationDays,
		ContactUnlockLimit: pkg.ContactUnlockLimit,
		PermittedFeatures:  pkg.PermittedFeatures,
		Active:             pkg.Active,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return AdminPackage{}, ErrNotFound
		}
		return AdminPackage{}, err
	}

	if err := insertAuditLogTx(ctx, q, adminID, "package.update", "package", &packageID, nil); err != nil {
		return AdminPackage{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return AdminPackage{}, err
	}

	return AdminPackage{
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
	}, nil
}

func (s *AdminService) DeletePackage(ctx context.Context, adminID, packageID uuid.UUID) error {
	activeCount, err := s.repo.CountActiveEntitlementsForPackage(ctx, packageID)
	if err != nil {
		return err
	}
	if activeCount > 0 {
		return ErrHasActiveEntitlements
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	q := db.New(tx)
	if err := q.AdminSoftDeletePackage(ctx, packageID); err != nil {
		return err
	}

	if err := insertAuditLogTx(ctx, q, adminID, "package.delete", "package", &packageID, nil); err != nil {
		return err
	}

	return tx.Commit(ctx)
}

func (s *AdminService) ListCategories(ctx context.Context) ([]AdminCategory, error) {
	return s.repo.ListCategories(ctx)
}

func (s *AdminService) CreateCategory(ctx context.Context, adminID uuid.UUID, cat AdminCategory) (AdminCategory, error) {
	if cat.Name == "" || (cat.Type != "industry" && cat.Type != "occupation" && cat.Type != "skill") {
		return AdminCategory{}, ErrValidation
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return AdminCategory{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	q := db.New(tx)
	row, err := q.AdminCreateCategory(ctx, db.AdminCreateCategoryParams{
		Name: cat.Name,
		Type: cat.Type,
	})
	if err != nil {
		return AdminCategory{}, err
	}

	if err := insertAuditLogTx(ctx, q, adminID, "category.create", "category", &row.ID, nil); err != nil {
		return AdminCategory{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return AdminCategory{}, err
	}

	return AdminCategory{
		ID:        row.ID,
		Name:      row.Name,
		Type:      row.Type,
		Active:    row.Active,
		CreatedAt: row.CreatedAt.Time,
		UpdatedAt: row.UpdatedAt.Time,
	}, nil
}

func (s *AdminService) UpdateCategory(ctx context.Context, adminID, categoryID uuid.UUID, cat AdminCategory) (AdminCategory, error) {
	if cat.Name == "" || (cat.Type != "industry" && cat.Type != "occupation" && cat.Type != "skill") {
		return AdminCategory{}, ErrValidation
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return AdminCategory{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	q := db.New(tx)
	row, err := q.AdminUpdateCategory(ctx, db.AdminUpdateCategoryParams{
		ID:     categoryID,
		Name:   cat.Name,
		Type:   cat.Type,
		Active: cat.Active,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return AdminCategory{}, ErrNotFound
		}
		return AdminCategory{}, err
	}

	if err := insertAuditLogTx(ctx, q, adminID, "category.update", "category", &categoryID, nil); err != nil {
		return AdminCategory{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return AdminCategory{}, err
	}

	return AdminCategory{
		ID:        row.ID,
		Name:      row.Name,
		Type:      row.Type,
		Active:    row.Active,
		CreatedAt: row.CreatedAt.Time,
		UpdatedAt: row.UpdatedAt.Time,
	}, nil
}

func (s *AdminService) DeleteCategory(ctx context.Context, adminID, categoryID uuid.UUID) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	q := db.New(tx)
	if err := q.AdminSoftDeleteCategory(ctx, categoryID); err != nil {
		return err
	}

	if err := insertAuditLogTx(ctx, q, adminID, "category.delete", "category", &categoryID, nil); err != nil {
		return err
	}

	return tx.Commit(ctx)
}

func (s *AdminService) ListAuditLog(ctx context.Context, actionFilter string, limit, offset int32) ([]AuditLogEntry, int64, error) {
	items, err := s.repo.ListAuditLog(ctx, actionFilter, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	total, err := s.repo.CountAuditLogFiltered(ctx, actionFilter)
	if err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

func insertAuditLogTx(ctx context.Context, q *db.Queries, adminID uuid.UUID, actionType, entityType string, entityID *uuid.UUID, details map[string]any) error {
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
	return q.InsertAuditLog(ctx, db.InsertAuditLogParams{
		AdminID:    adminID,
		ActionType: actionType,
		EntityType: entityType,
		EntityID:   entityIDVal,
		Details:    detailsBytes,
	})
}

func translatePaymentStatus(dbStatus string) string {
	if dbStatus == "paid" {
		return "completed"
	}
	return dbStatus
}

func verificationRecordFromRow(row db.Verification) VerificationRecord {
	r := VerificationRecord{
		ID:           row.ID,
		CandidateID:  row.CandidateID,
		DocumentType: row.DocumentType,
		Status:       row.Status,
		ReviewNotes:  row.ReviewNotes,
		CreatedAt:    row.CreatedAt.Time,
		UpdatedAt:    row.UpdatedAt.Time,
	}
	if row.ReviewerID.Valid {
		id := uuid.UUID(row.ReviewerID.Bytes)
		r.ReviewerID = &id
	}
	if row.PremiumCategoryAwarded != nil {
		v := *row.PremiumCategoryAwarded
		r.PremiumCategoryAwarded = &v
	}
	if row.StorageKey != nil {
		r.StorageKey = row.StorageKey
	}
	return r
}
