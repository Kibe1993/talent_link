package httpapi

import (
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5/middleware"

	"hrassistant/api/internal/httpapi/respond"
)

type adminStatsResponse struct {
	TotalCandidates      int64 `json:"totalCandidates"`
	TotalEmployers       int64 `json:"totalEmployers"`
	PendingVerifications int64 `json:"pendingVerifications"`
	ActivePackages       int64 `json:"activePackages"`
	RevenueCents         int64 `json:"revenueCents"`
}

func (h *adminHandler) stats(w http.ResponseWriter, r *http.Request) {
	result, err := h.statsSvc.GetStats(r.Context())
	if err != nil {
		slog.Error("admin.stats.fetch", "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not retrieve stats.")
		return
	}
	slog.Info("admin.stats.fetch", "request_id", middleware.GetReqID(r.Context()))
	respond.JSON(w, http.StatusOK, adminStatsResponse{
		TotalCandidates:      result.TotalCandidates,
		TotalEmployers:       result.TotalEmployers,
		PendingVerifications: result.PendingVerifications,
		ActivePackages:       result.ActivePackages,
		RevenueCents:         result.RevenueCents,
	})
}

func (h *adminHandler) activity(w http.ResponseWriter, r *http.Request) {
	items, err := h.statsSvc.ListRecentActivity(r.Context())
	if err != nil {
		slog.Error("admin.activity.fetch", "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not retrieve activity.")
		return
	}
	slog.Info("admin.activity.fetch", "request_id", middleware.GetReqID(r.Context()))
	respond.JSON(w, http.StatusOK, map[string]any{"items": items})
}
