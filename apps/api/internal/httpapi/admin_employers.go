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

type adminEmployerListItem struct {
	ID            string `json:"id"`
	Organization  string `json:"organization"`
	ContactName   string `json:"contactName"`
	AccountStatus string `json:"accountStatus"`
	CreatedAt     string `json:"createdAt"`
}

type adminEmployerDetail struct {
	ID            string `json:"id"`
	Email         string `json:"email"`
	Organization  string `json:"organization"`
	ContactName   string `json:"contactName"`
	About         string `json:"about"`
	AccountStatus string `json:"accountStatus"`
	CreatedAt     string `json:"createdAt"`
}

func (h *adminHandler) listEmployers(w http.ResponseWriter, r *http.Request) {
	pg := respond.ParseAdminPagination(r)
	search := r.URL.Query().Get("search")
	accountStatus := r.URL.Query().Get("accountStatus")

	items, total, err := h.employersSvc.ListEmployers(r.Context(), search, accountStatus, int32(pg.PageSize), int32(pg.Offset()))
	if err != nil {
		slog.Error("admin.employers.list", "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not list employers.")
		return
	}
	slog.Info("admin.employers.list", "page", pg.Page, "total", total, "request_id", middleware.GetReqID(r.Context()))
	result := make([]adminEmployerListItem, 0, len(items))
	for _, item := range items {
		result = append(result, adminEmployerListItem{
			ID:            item.ID.String(),
			Organization:  item.Organization,
			ContactName:   item.ContactName,
			AccountStatus: item.AccountStatus,
			CreatedAt:     item.CreatedAt.Format("2006-01-02T15:04:05Z"),
		})
	}
	respond.JSON(w, http.StatusOK, paginationEnvelope[adminEmployerListItem]{
		Items: result, Page: pg.Page, PageSize: pg.PageSize, Total: total,
	})
}

func (h *adminHandler) getEmployer(w http.ResponseWriter, r *http.Request) {
	id, ok := respond.ParseUUIDParam(r, "id")
	if !ok {
		respond.InvalidID(w, "Employer ID must be a valid UUID.")
		return
	}
	detail, err := h.employersSvc.GetEmployerDetail(r.Context(), id)
	if err != nil {
		if errors.Is(err, marketplace.ErrNotFound) {
			respond.Error(w, http.StatusNotFound, "employer_not_found", "Employer not found", "No employer exists with that ID.")
			return
		}
		slog.Error("admin.employer.detail", "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not retrieve employer.")
		return
	}
	slog.Info("admin.employer.detail", "employer_id", id, "request_id", middleware.GetReqID(r.Context()))
	respond.JSON(w, http.StatusOK, adminEmployerDetail{
		ID:            detail.ID.String(),
		Email:         detail.Email,
		Organization:  detail.Organization,
		ContactName:   detail.ContactName,
		About:         detail.About,
		AccountStatus: detail.AccountStatus,
		CreatedAt:     detail.CreatedAt.Format("2006-01-02T15:04:05Z"),
	})
}

func (h *adminHandler) suspendEmployer(w http.ResponseWriter, r *http.Request) {
	h.employerMutation(w, r, "suspend", func(adminID, employerID uuid.UUID) error {
		return h.employersSvc.SuspendEmployer(r.Context(), adminID, employerID)
	})
}

func (h *adminHandler) activateEmployer(w http.ResponseWriter, r *http.Request) {
	h.employerMutation(w, r, "activate", func(adminID, employerID uuid.UUID) error {
		return h.employersSvc.ActivateEmployer(r.Context(), adminID, employerID)
	})
}

func (h *adminHandler) employerMutation(w http.ResponseWriter, r *http.Request, action string, fn func(adminID, employerID uuid.UUID) error) {
	id, ok := respond.ParseUUIDParam(r, "id")
	if !ok {
		respond.InvalidID(w, "Employer ID must be a valid UUID.")
		return
	}
	adminID, ok := adminIDFromContext(r)
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "Admin identity required.")
		return
	}
	if err := fn(adminID, id); err != nil {
		switch {
		case errors.Is(err, marketplace.ErrNotFound):
			respond.Error(w, http.StatusNotFound, "employer_not_found", "Employer not found", "No employer exists with that ID.")
		case errors.Is(err, marketplace.ErrCannotSuspendSelf):
			respond.Error(w, http.StatusConflict, "cannot_suspend_self", "Cannot suspend self", "An admin cannot suspend their own account.")
		case errors.Is(err, marketplace.ErrAlreadySuspended):
			respond.Error(w, http.StatusConflict, "already_suspended", "Already suspended", "Employer is already suspended.")
		case errors.Is(err, marketplace.ErrAlreadyActive):
			respond.Error(w, http.StatusConflict, "already_active", "Already active", "Employer is already active.")
		default:
			slog.Error("admin.employer."+action, "err", err, "request_id", middleware.GetReqID(r.Context()))
			respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not update employer.")
		}
		return
	}
	slog.Info("admin.employer."+action, "employer_id", id, "request_id", middleware.GetReqID(r.Context()))
	respond.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}
