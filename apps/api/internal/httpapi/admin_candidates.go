package httpapi

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5/middleware"
	"github.com/google/uuid"

	"hrassistant/api/internal/httpapi/respond"
	"hrassistant/api/internal/marketplace"
)

type adminCandidateListItem struct {
	ID                 string `json:"id"`
	FullName           string `json:"fullName"`
	Headline           string `json:"headline"`
	VerificationStatus string `json:"verificationStatus"`
	AccountStatus      string `json:"accountStatus"`
	ProfileCompletion  int32  `json:"profileCompletion"`
	CreatedAt          string `json:"createdAt"`
}

type adminCandidateDetail struct {
	ID                 string `json:"id"`
	Email              string `json:"email"`
	FullName           string `json:"fullName"`
	Headline           string `json:"headline"`
	Bio                string `json:"bio"`
	VerificationStatus string `json:"verificationStatus"`
	ProfileCompletion  int32  `json:"profileCompletion"`
	ProfileStatus      string `json:"profileStatus"`
	Phone              string `json:"phone"`
	AccountStatus      string `json:"accountStatus"`
	CreatedAt          string `json:"createdAt"`
}

func (h *adminHandler) listCandidates(w http.ResponseWriter, r *http.Request) {
	pg := respond.ParseAdminPagination(r)
	search := r.URL.Query().Get("search")
	verifStatus := r.URL.Query().Get("verificationStatus")
	accountStatus := r.URL.Query().Get("accountStatus")

	items, total, err := h.candidatesSvc.ListCandidates(r.Context(), search, verifStatus, accountStatus, int32(pg.PageSize), int32(pg.Offset()))
	if err != nil {
		slog.Error("admin.candidates.list", "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not list candidates.")
		return
	}
	slog.Info("admin.candidates.list", "page", pg.Page, "total", total, "request_id", middleware.GetReqID(r.Context()))
	respond.JSON(w, http.StatusOK, paginationEnvelope[adminCandidateListItem]{
		Items:    mapCandidateListItems(items),
		Page:     pg.Page,
		PageSize: pg.PageSize,
		Total:    total,
	})
}

func (h *adminHandler) getCandidate(w http.ResponseWriter, r *http.Request) {
	id, ok := respond.ParseUUIDParam(r, "id")
	if !ok {
		respond.InvalidID(w, "Candidate ID must be a valid UUID.")
		return
	}
	detail, err := h.candidatesSvc.GetCandidateDetail(r.Context(), id)
	if err != nil {
		if errors.Is(err, marketplace.ErrNotFound) {
			respond.Error(w, http.StatusNotFound, "candidate_not_found", "Candidate not found", "No candidate exists with that ID.")
			return
		}
		slog.Error("admin.candidate.detail", "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not retrieve candidate.")
		return
	}
	slog.Info("admin.candidate.detail", "candidate_id", id, "request_id", middleware.GetReqID(r.Context()))
	respond.JSON(w, http.StatusOK, adminCandidateDetail{
		ID:                 detail.ID.String(),
		Email:              detail.Email,
		FullName:           detail.FullName,
		Headline:           detail.Headline,
		Bio:                detail.Bio,
		VerificationStatus: detail.VerificationStatus,
		ProfileCompletion:  detail.ProfileCompletion,
		ProfileStatus:      detail.ProfileStatus,
		Phone:              detail.Phone,
		AccountStatus:      detail.AccountStatus,
		CreatedAt:          detail.CreatedAt.Format("2006-01-02T15:04:05Z"),
	})
}

func (h *adminHandler) verifyCandidate(w http.ResponseWriter, r *http.Request) {
	h.candidateMutation(w, r, "verify", func(adminID, candidateID uuid.UUID) error {
		_, err := h.candidatesSvc.VerifyCandidate(r.Context(), adminID, candidateID)
		return err
	})
}

func (h *adminHandler) suspendCandidate(w http.ResponseWriter, r *http.Request) {
	h.candidateMutation(w, r, "suspend", func(adminID, candidateID uuid.UUID) error {
		return h.candidatesSvc.SuspendCandidate(r.Context(), adminID, candidateID)
	})
}

func (h *adminHandler) activateCandidate(w http.ResponseWriter, r *http.Request) {
	h.candidateMutation(w, r, "activate", func(adminID, candidateID uuid.UUID) error {
		return h.candidatesSvc.ActivateCandidate(r.Context(), adminID, candidateID)
	})
}

func (h *adminHandler) deleteCandidate(w http.ResponseWriter, r *http.Request) {
	id, ok := respond.ParseUUIDParam(r, "id")
	if !ok {
		respond.InvalidID(w, "Candidate ID must be a valid UUID.")
		return
	}
	adminID, ok := adminIDFromContext(r)
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "Admin identity required.")
		return
	}
	if err := h.candidatesSvc.DeleteCandidate(r.Context(), adminID, id); err != nil {
		handleCandidateMutationError(w, r, "delete", err)
		return
	}
	slog.Info("admin.candidate.delete", "candidate_id", id, "request_id", middleware.GetReqID(r.Context()))
	w.WriteHeader(http.StatusNoContent)
}

func (h *adminHandler) candidateMutation(w http.ResponseWriter, r *http.Request, action string, fn func(adminID, candidateID uuid.UUID) error) {
	id, ok := respond.ParseUUIDParam(r, "id")
	if !ok {
		respond.InvalidID(w, "Candidate ID must be a valid UUID.")
		return
	}
	adminID, ok := adminIDFromContext(r)
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "Admin identity required.")
		return
	}
	if err := fn(adminID, id); err != nil {
		handleCandidateMutationError(w, r, action, err)
		return
	}
	slog.Info("admin.candidate."+action, "candidate_id", id, "request_id", middleware.GetReqID(r.Context()))
	respond.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func handleCandidateMutationError(w http.ResponseWriter, r *http.Request, action string, err error) {
	switch {
	case errors.Is(err, marketplace.ErrNotFound):
		respond.Error(w, http.StatusNotFound, "candidate_not_found", "Candidate not found", "No candidate exists with that ID.")
	case errors.Is(err, marketplace.ErrAlreadyVerified):
		respond.Error(w, http.StatusConflict, "already_verified", "Already verified", "Candidate is already verified.")
	case errors.Is(err, marketplace.ErrAlreadySuspended):
		respond.Error(w, http.StatusConflict, "already_suspended", "Already suspended", "Candidate is already suspended.")
	case errors.Is(err, marketplace.ErrAlreadyActive):
		respond.Error(w, http.StatusConflict, "already_active", "Already active", "Candidate is already active.")
	case errors.Is(err, marketplace.ErrAlreadyDeleted):
		respond.Error(w, http.StatusConflict, "already_deleted", "Already deleted", "Candidate is already deleted.")
	default:
		slog.Error("admin.candidate."+action, "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not update candidate.")
	}
}

func mapCandidateListItems(items []marketplace.AdminCandidateListItem) []adminCandidateListItem {
	result := make([]adminCandidateListItem, 0, len(items))
	for _, item := range items {
		result = append(result, adminCandidateListItem{
			ID:                 item.ID.String(),
			FullName:           item.FullName,
			Headline:           item.Headline,
			VerificationStatus: item.VerificationStatus,
			AccountStatus:      item.AccountStatus,
			ProfileCompletion:  item.ProfileCompletion,
			CreatedAt:          item.CreatedAt.Format("2006-01-02T15:04:05Z"),
		})
	}
	return result
}
