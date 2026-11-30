package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5/middleware"
	"github.com/google/uuid"

	"hrassistant/api/internal/httpapi/respond"
	"hrassistant/api/internal/marketplace"
)

type entitlementUnlocker interface {
	Unlock(ctx context.Context, employerID, candidateID uuid.UUID) (marketplace.UnlockResult, error)
}

type entitlementGetter interface {
	GetActiveForEmployer(ctx context.Context, employerID uuid.UUID) (marketplace.Entitlement, error)
	GetUsageMetrics(ctx context.Context, ent marketplace.Entitlement) marketplace.UsageMetrics
}

type unlockedLister interface {
	ListUnlocked(ctx context.Context, employerID uuid.UUID) ([]marketplace.UnlockedContact, error)
}

type entitlementsHandler struct {
	unlockSvc entitlementUnlocker
	getter    entitlementGetter
	lister    unlockedLister
	employer  employerResolver
}

func NewEntitlementsHandler(u entitlementUnlocker, g entitlementGetter, l unlockedLister, er employerResolver) *entitlementsHandler {
	return &entitlementsHandler{unlockSvc: u, getter: g, lister: l, employer: er}
}

type unlockRequest struct {
	CandidateID string `json:"candidateId"`
}

type unlockResponse struct {
	CandidateID      string `json:"candidateId"`
	Phone            string `json:"phone"`
	Email            string `json:"email"`
	UnlockedAt       string `json:"unlockedAt"`
	UnlocksRemaining *int32 `json:"unlocksRemaining"`
}

func (h *entitlementsHandler) unlock(w http.ResponseWriter, r *http.Request) {
	profile, ok := principalFrom(r.Context())
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
		return
	}
	var body unlockRequest
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		respond.InvalidBody(w, "The request body is not valid JSON.")
		return
	}
	candidateID, err := uuid.Parse(body.CandidateID)
	if err != nil {
		respond.InvalidBody(w, "The candidateId must be a valid UUID.")
		return
	}
	employer, err := h.employer.GetByUserID(r.Context(), profile.User.ID)
	if err != nil {
		respond.Error(w, http.StatusNotFound, "profile_not_found", "Employer profile not found", "The employer profile could not be found.")
		return
	}
	result, err := h.unlockSvc.Unlock(r.Context(), employer.ID, candidateID)
	if err != nil {
		switch {
		case errors.Is(err, marketplace.ErrNoActiveEntitlement):
			respond.Error(w, http.StatusForbidden, "no_active_entitlement", "No active entitlement", "The employer has no active entitlement.")
		case errors.Is(err, marketplace.ErrEntitlementExpired):
			respond.Error(w, http.StatusForbidden, "entitlement_expired", "Entitlement expired", "The active entitlement has expired.")
		case errors.Is(err, marketplace.ErrUnlockLimitReached):
			respond.Error(w, http.StatusForbidden, "unlock_limit_reached", "Unlock limit reached", "The entitlement has no remaining contact unlocks.")
		case errors.Is(err, marketplace.ErrNotFound):
			respond.Error(w, http.StatusNotFound, "candidate_not_found", "Candidate not found", "The candidate profile was not found.")
		default:
			slog.Error("entitlement.unlock_failed", "err", err, "request_id", middleware.GetReqID(r.Context()))
			respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "The unlock could not be completed.")
		}
		return
	}
	respond.JSON(w, http.StatusOK, unlockResponse{
		CandidateID:      result.CandidateID.String(),
		Phone:            result.Phone,
		Email:            result.Email,
		UnlockedAt:       result.UnlockedAt.UTC().Format("2006-01-02T15:04:05Z07:00"),
		UnlocksRemaining: result.UnlocksRemaining,
	})
}

type activeEntitlementResponse struct {
	ID               string `json:"id"`
	Tier             string `json:"tier"`
	Status           string `json:"status"`
	UnlocksUsed      int32  `json:"unlocksUsed"`
	UnlocksRemaining *int32 `json:"unlocksRemaining"`
	DaysRemaining    int32  `json:"daysRemaining"`
	ExpiresAt        string `json:"expiresAt"`
}

func (h *entitlementsHandler) getActive(w http.ResponseWriter, r *http.Request) {
	profile, ok := principalFrom(r.Context())
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
		return
	}
	employer, err := h.employer.GetByUserID(r.Context(), profile.User.ID)
	if err != nil {
		respond.Error(w, http.StatusNotFound, "profile_not_found", "Employer profile not found", "The employer profile could not be found.")
		return
	}
	ent, err := h.getter.GetActiveForEmployer(r.Context(), employer.ID)
	if err != nil {
		if errors.Is(err, marketplace.ErrNoActiveEntitlement) {
			respond.Error(w, http.StatusNotFound, "no_active_entitlement", "No active entitlement", "The employer has no active entitlement.")
			return
		}
		slog.Error("entitlement.get_active_failed", "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "The entitlement could not be loaded.")
		return
	}
	metrics := h.getter.GetUsageMetrics(r.Context(), ent)
	respond.JSON(w, http.StatusOK, activeEntitlementResponse{
		ID:               ent.ID.String(),
		Tier:             "active",
		Status:           ent.Status,
		UnlocksUsed:      ent.UnlocksUsed,
		UnlocksRemaining: metrics.UnlocksRemaining,
		DaysRemaining:    metrics.DaysRemaining,
		ExpiresAt:        ent.ExpiresAt.UTC().Format("2006-01-02T15:04:05Z07:00"),
	})
}

type unlockedContactResponse struct {
	ID          string `json:"id"`
	CandidateID string `json:"candidateId"`
	Name        string `json:"name"`
	Headline    string `json:"headline"`
	Phone       string `json:"phone"`
	Email       string `json:"email"`
	UnlockedAt  string `json:"unlockedAt"`
}

type unlockedListResponse struct {
	Contacts []unlockedContactResponse `json:"contacts"`
}

func (h *entitlementsHandler) listUnlocked(w http.ResponseWriter, r *http.Request) {
	profile, ok := principalFrom(r.Context())
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
		return
	}
	employer, err := h.employer.GetByUserID(r.Context(), profile.User.ID)
	if err != nil {
		respond.Error(w, http.StatusNotFound, "profile_not_found", "Employer profile not found", "The employer profile could not be found.")
		return
	}
	contacts, err := h.lister.ListUnlocked(r.Context(), employer.ID)
	if err != nil {
		slog.Error("entitlement.list_unlocked_failed", "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "The unlocked contacts could not be loaded.")
		return
	}
	items := make([]unlockedContactResponse, 0, len(contacts))
	for _, c := range contacts {
		items = append(items, unlockedContactResponse{
			ID:          c.ID.String(),
			CandidateID: c.CandidateID.String(),
			Name:        c.Name,
			Headline:    c.Headline,
			Phone:       c.Phone,
			Email:       c.Email,
			UnlockedAt:  c.UnlockedAt.UTC().Format("2006-01-02T15:04:05Z07:00"),
		})
	}
	respond.JSON(w, http.StatusOK, unlockedListResponse{Contacts: items})
}
