package httpapi

import (
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5/middleware"

	"hrassistant/api/internal/httpapi/respond"
)

type auditLogEntryResponse struct {
	ID         string         `json:"id"`
	AdminID    string         `json:"adminId"`
	ActionType string         `json:"actionType"`
	EntityType string         `json:"entityType"`
	EntityID   *string        `json:"entityId"`
	Details    map[string]any `json:"details"`
	CreatedAt  string         `json:"createdAt"`
	AdminEmail string         `json:"adminEmail"`
}

func (h *adminHandler) listAuditLog(w http.ResponseWriter, r *http.Request) {
	pg := respond.ParseAdminPagination(r)
	actionFilter := r.URL.Query().Get("action")

	items, total, err := h.auditSvc.ListAuditLog(r.Context(), actionFilter, int32(pg.PageSize), int32(pg.Offset()))
	if err != nil {
		slog.Error("admin.audit.list", "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not list audit log.")
		return
	}
	slog.Info("admin.audit.list", "page", pg.Page, "total", total, "request_id", middleware.GetReqID(r.Context()))
	result := make([]auditLogEntryResponse, 0, len(items))
	for _, item := range items {
		var entityID *string
		if item.EntityID != nil {
			s := item.EntityID.String()
			entityID = &s
		}
		result = append(result, auditLogEntryResponse{
			ID:         item.ID.String(),
			AdminID:    item.AdminID.String(),
			ActionType: item.ActionType,
			EntityType: item.EntityType,
			EntityID:   entityID,
			Details:    item.Details,
			CreatedAt:  item.CreatedAt.Format("2006-01-02T15:04:05Z"),
			AdminEmail: item.AdminEmail,
		})
	}
	respond.JSON(w, http.StatusOK, paginationEnvelope[auditLogEntryResponse]{
		Items: result, Page: pg.Page, PageSize: pg.PageSize, Total: total,
	})
}
