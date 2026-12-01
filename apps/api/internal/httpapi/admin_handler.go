package httpapi

import (
	"context"
	"net/http"
	"time"

	"github.com/google/uuid"

	"hrassistant/api/internal/marketplace"
)

type adminStatsGetter interface {
	GetStats(ctx context.Context) (marketplace.AdminStats, error)
	ListRecentActivity(ctx context.Context) ([]marketplace.AdminActivityEntry, error)
}

type adminCandidateManager interface {
	ListCandidates(ctx context.Context, search, verificationStatus, accountStatus string, limit, offset int32) ([]marketplace.AdminCandidateListItem, int64, error)
	GetCandidateDetail(ctx context.Context, id uuid.UUID) (marketplace.AdminCandidateDetail, error)
	VerifyCandidate(ctx context.Context, adminID, candidateID uuid.UUID) (marketplace.AdminCandidateDetail, error)
	SuspendCandidate(ctx context.Context, adminID, candidateID uuid.UUID) error
	ActivateCandidate(ctx context.Context, adminID, candidateID uuid.UUID) error
	DeleteCandidate(ctx context.Context, adminID, candidateID uuid.UUID) error
}

type adminEmployerManager interface {
	ListEmployers(ctx context.Context, search, accountStatus string, limit, offset int32) ([]marketplace.AdminEmployerListItem, int64, error)
	GetEmployerDetail(ctx context.Context, id uuid.UUID) (marketplace.AdminEmployerDetail, error)
	SuspendEmployer(ctx context.Context, adminID, employerID uuid.UUID) error
	ActivateEmployer(ctx context.Context, adminID, employerID uuid.UUID) error
}

type adminVerificationManager interface {
	ListVerificationQueue(ctx context.Context, limit, offset int32) ([]marketplace.VerificationQueueEntry, int64, error)
	DecideVerification(ctx context.Context, adminID, verificationID uuid.UUID, decision, reason string) (marketplace.VerificationRecord, error)
}

type adminPaymentManager interface {
	ListPayments(ctx context.Context, statusFilter string, limit, offset int32) ([]marketplace.AdminPaymentTransaction, int64, error)
	GetRevenueSummary(ctx context.Context) (marketplace.RevenueSummary, error)
	RefundPayment(ctx context.Context, adminID, paymentID uuid.UUID, reason string) (marketplace.AdminPaymentTransaction, error)
}

type adminPackageManager interface {
	ListAllPackages(ctx context.Context) ([]marketplace.AdminPackage, error)
	CreatePackage(ctx context.Context, adminID uuid.UUID, pkg marketplace.AdminPackage) (marketplace.AdminPackage, error)
	UpdatePackage(ctx context.Context, adminID, packageID uuid.UUID, pkg marketplace.AdminPackage) (marketplace.AdminPackage, error)
	DeletePackage(ctx context.Context, adminID, packageID uuid.UUID) error
}

type adminCategoryManager interface {
	ListCategories(ctx context.Context) ([]marketplace.AdminCategory, error)
	CreateCategory(ctx context.Context, adminID uuid.UUID, cat marketplace.AdminCategory) (marketplace.AdminCategory, error)
	UpdateCategory(ctx context.Context, adminID, categoryID uuid.UUID, cat marketplace.AdminCategory) (marketplace.AdminCategory, error)
	DeleteCategory(ctx context.Context, adminID, categoryID uuid.UUID) error
}

type adminAuditManager interface {
	ListAuditLog(ctx context.Context, actionFilter string, limit, offset int32) ([]marketplace.AuditLogEntry, int64, error)
}

type adminHandler struct {
	statsSvc      adminStatsGetter
	candidatesSvc adminCandidateManager
	employersSvc  adminEmployerManager
	verifsSvc     adminVerificationManager
	paymentsSvc   adminPaymentManager
	packagesSvc   adminPackageManager
	categoriesSvc adminCategoryManager
	auditSvc      adminAuditManager
}

func NewAdminHandler(service *marketplace.AdminService) *adminHandler {
	return &adminHandler{
		statsSvc:      service,
		candidatesSvc: service,
		employersSvc:  service,
		verifsSvc:     service,
		paymentsSvc:   service,
		packagesSvc:   service,
		categoriesSvc: service,
		auditSvc:      service,
	}
}

type paginationEnvelope[T any] struct {
	Items      []T     `json:"items"`
	Page       int     `json:"page"`
	PageSize   int     `json:"pageSize"`
	Total      int64   `json:"total"`
	NextCursor *string `json:"nextCursor"`
}

type timestampResponse struct {
	Timestamp time.Time `json:"timestamp"`
}

func adminIDFromContext(r *http.Request) (uuid.UUID, bool) {
	profile, ok := principalFrom(r.Context())
	if !ok {
		return uuid.Nil, false
	}
	return profile.User.ID, true
}
