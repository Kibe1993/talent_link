package httpapi

import (
	"context"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5/middleware"

	"hrassistant/api/internal/httpapi/respond"
	"hrassistant/api/internal/marketplace"
)

type packageLister interface {
	List(ctx context.Context) ([]marketplace.Package, error)
}

type packagesHandler struct {
	service packageLister
}

func newPackagesHandler(service packageLister) *packagesHandler {
	return &packagesHandler{service: service}
}

func (h *packagesHandler) list(w http.ResponseWriter, r *http.Request) {
	packages, err := h.service.List(r.Context())
	if err != nil {
		slog.Error("packages.list_failed", "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "The packages could not be loaded.")
		return
	}
	slog.Info("packages.list", "count", len(packages), "request_id", middleware.GetReqID(r.Context()))
	respond.JSON(w, http.StatusOK, packagesResponse{Packages: packages})
}

type packagesResponse struct {
	Packages []marketplace.Package `json:"packages"`
}
