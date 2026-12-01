package httpapi

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5/middleware"

	"hrassistant/api/internal/httpapi/respond"
	"hrassistant/api/internal/marketplace"
)

type verificationQueueEntry struct {
	ID            string `json:"id"`
	CandidateID   string `json:"candidateId"`
	DocumentType  string `json:"documentType"`
	Status        string `json:"status"`
	CandidateName string `json:"candidateName"`
	CreatedAt     string `json:"createdAt"`
}

type verificationDecisionRequest struct {
	Decision string `json:"decision"`
	Reason   string `json:"reason"`
}

func (h *adminHandler) listVerificationQueue(w http.ResponseWriter, r *http.Request) {
	pg := respond.ParseAdminPagination(r)
	items, total, err := h.verifsSvc.ListVerificationQueue(r.Context(), int32(pg.PageSize), int32(pg.Offset()))
	if err != nil {
		slog.Error("admin.verification.queue", "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not list verification queue.")
		return
	}
	slog.Info("admin.verification.queue", "page", pg.Page, "total", total, "request_id", middleware.GetReqID(r.Context()))
	result := make([]verificationQueueEntry, 0, len(items))
	for _, item := range items {
		result = append(result, verificationQueueEntry{
			ID:            item.ID.String(),
			CandidateID:   item.CandidateID.String(),
			DocumentType:  item.DocumentType,
			Status:        item.Status,
			CandidateName: item.CandidateName,
			CreatedAt:     item.CreatedAt.Format("2006-01-02T15:04:05Z"),
		})
	}
	respond.JSON(w, http.StatusOK, paginationEnvelope[verificationQueueEntry]{
		Items: result, Page: pg.Page, PageSize: pg.PageSize, Total: total,
	})
}

func (h *adminHandler) decideVerification(w http.ResponseWriter, r *http.Request) {
	id, ok := respond.ParseUUIDParam(r, "id")
	if !ok {
		respond.InvalidID(w, "Verification ID must be a valid UUID.")
		return
	}
	adminID, ok := adminIDFromContext(r)
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "Admin identity required.")
		return
	}
	var req verificationDecisionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respond.InvalidBody(w, "Request body must be valid JSON.")
		return
	}
	if req.Decision != "approved" && req.Decision != "rejected" {
		respond.Error(w, http.StatusBadRequest, "invalid_decision", "Invalid decision", "Decision must be 'approved' or 'rejected'.")
		return
	}
	if req.Decision == "rejected" && req.Reason == "" {
		respond.Error(w, http.StatusBadRequest, "reason_required", "Reason required", "A reason is required when rejecting a verification.")
		return
	}

	record, err := h.verifsSvc.DecideVerification(r.Context(), adminID, id, req.Decision, req.Reason)
	if err != nil {
		switch {
		case errors.Is(err, marketplace.ErrAlreadyProcessed):
			respond.Error(w, http.StatusConflict, "already_processed", "Already processed", "This verification has already been processed.")
		case errors.Is(err, marketplace.ErrCannotReviewOwn):
			respond.Error(w, http.StatusConflict, "cannot_review_own", "Cannot review own", "An admin cannot review their own verification.")
		case errors.Is(err, marketplace.ErrReasonRequired):
			respond.Error(w, http.StatusBadRequest, "reason_required", "Reason required", "A reason is required when rejecting.")
		case errors.Is(err, marketplace.ErrValidation):
			respond.Error(w, http.StatusBadRequest, "validation_failed", "Validation failed", "Invalid decision value.")
		default:
			slog.Error("admin.verification.decision", "err", err, "request_id", middleware.GetReqID(r.Context()))
			respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not process verification.")
		}
		return
	}
	slog.Info("admin.verification.decision", "verification_id", id, "decision", req.Decision, "candidate_id", record.CandidateID, "request_id", middleware.GetReqID(r.Context()))
	respond.JSON(w, http.StatusOK, map[string]string{"status": record.Status})
}
