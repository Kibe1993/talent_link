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

type adminPackageItem struct {
	ID                 string   `json:"id"`
	Name               string   `json:"name"`
	Description        string   `json:"description"`
	PriceCents         int32    `json:"priceCents"`
	Currency           string   `json:"currency"`
	AccessDurationDays int32    `json:"accessDurationDays"`
	ContactUnlockLimit int32    `json:"contactUnlockLimit"`
	PermittedFeatures  []string `json:"permittedFeatures"`
	PackageType        string   `json:"packageType"`
	Active             bool     `json:"active"`
	CreatedAt          string   `json:"createdAt"`
	UpdatedAt          string   `json:"updatedAt"`
}

type createPackageRequest struct {
	Name               string   `json:"name"`
	Description        string   `json:"description"`
	PriceCents         int32    `json:"priceCents"`
	Currency           string   `json:"currency"`
	AccessDurationDays int32    `json:"accessDurationDays"`
	ContactUnlockLimit int32    `json:"contactUnlockLimit"`
	PermittedFeatures  []string `json:"permittedFeatures"`
	PackageType        string   `json:"packageType"`
}

type updatePackageRequest struct {
	Name               string   `json:"name"`
	Description        string   `json:"description"`
	PriceCents         int32    `json:"priceCents"`
	AccessDurationDays int32    `json:"accessDurationDays"`
	ContactUnlockLimit int32    `json:"contactUnlockLimit"`
	PermittedFeatures  []string `json:"permittedFeatures"`
	Active             bool     `json:"active"`
}

func (h *adminHandler) listPackages(w http.ResponseWriter, r *http.Request) {
	items, err := h.packagesSvc.ListAllPackages(r.Context())
	if err != nil {
		slog.Error("admin.packages.list", "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not list packages.")
		return
	}
	slog.Info("admin.packages.list", "count", len(items), "request_id", middleware.GetReqID(r.Context()))
	result := make([]adminPackageItem, 0, len(items))
	for _, item := range items {
		result = append(result, mapPackageItem(item))
	}
	respond.JSON(w, http.StatusOK, map[string]any{"items": result})
}

func (h *adminHandler) createPackage(w http.ResponseWriter, r *http.Request) {
	adminID, ok := adminIDFromContext(r)
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "Admin identity required.")
		return
	}
	var req createPackageRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respond.InvalidBody(w, "Request body must be valid JSON.")
		return
	}
	if req.Name == "" || req.PriceCents <= 0 || req.AccessDurationDays <= 0 || req.ContactUnlockLimit < -1 {
		respond.Error(w, http.StatusBadRequest, "validation_failed", "Validation failed", "name required, priceCents>0, durationDays>0, contactUnlockLimit>=-1.")
		return
	}
	currency := req.Currency
	if currency == "" {
		currency = "KES"
	}

	pkg, err := h.packagesSvc.CreatePackage(r.Context(), adminID, marketplace.AdminPackage{
		Name:               req.Name,
		Description:        req.Description,
		PriceCents:         req.PriceCents,
		Currency:           currency,
		AccessDurationDays: req.AccessDurationDays,
		ContactUnlockLimit: req.ContactUnlockLimit,
		PermittedFeatures:  req.PermittedFeatures,
		PackageType:        req.PackageType,
	})
	if err != nil {
		handlePackageError(w, r, "create", err)
		return
	}
	slog.Info("admin.package.create", "package_id", pkg.ID, "request_id", middleware.GetReqID(r.Context()))
	respond.JSON(w, http.StatusCreated, mapPackageItem(pkg))
}

func (h *adminHandler) updatePackage(w http.ResponseWriter, r *http.Request) {
	id, ok := respond.ParseUUIDParam(r, "id")
	if !ok {
		respond.InvalidID(w, "Package ID must be a valid UUID.")
		return
	}
	adminID, ok := adminIDFromContext(r)
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "Admin identity required.")
		return
	}
	var req updatePackageRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respond.InvalidBody(w, "Request body must be valid JSON.")
		return
	}

	pkg, err := h.packagesSvc.UpdatePackage(r.Context(), adminID, id, marketplace.AdminPackage{
		Name:               req.Name,
		Description:        req.Description,
		PriceCents:         req.PriceCents,
		AccessDurationDays: req.AccessDurationDays,
		ContactUnlockLimit: req.ContactUnlockLimit,
		PermittedFeatures:  req.PermittedFeatures,
		Active:             req.Active,
	})
	if err != nil {
		handlePackageError(w, r, "update", err)
		return
	}
	slog.Info("admin.package.update", "package_id", id, "request_id", middleware.GetReqID(r.Context()))
	respond.JSON(w, http.StatusOK, mapPackageItem(pkg))
}

func (h *adminHandler) deletePackage(w http.ResponseWriter, r *http.Request) {
	id, ok := respond.ParseUUIDParam(r, "id")
	if !ok {
		respond.InvalidID(w, "Package ID must be a valid UUID.")
		return
	}
	adminID, ok := adminIDFromContext(r)
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "Admin identity required.")
		return
	}
	if err := h.packagesSvc.DeletePackage(r.Context(), adminID, id); err != nil {
		switch {
		case errors.Is(err, marketplace.ErrHasActiveEntitlements):
			respond.Error(w, http.StatusConflict, "has_active_entitlements", "Has active entitlements", "Cannot delete a package with active entitlements.")
		default:
			slog.Error("admin.package.delete", "err", err, "request_id", middleware.GetReqID(r.Context()))
			respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not delete package.")
		}
		return
	}
	slog.Info("admin.package.delete", "package_id", id, "request_id", middleware.GetReqID(r.Context()))
	w.WriteHeader(http.StatusNoContent)
}

func handlePackageError(w http.ResponseWriter, r *http.Request, action string, err error) {
	switch {
	case errors.Is(err, marketplace.ErrValidation):
		respond.Error(w, http.StatusBadRequest, "validation_failed", "Validation failed", "Invalid package data.")
	case errors.Is(err, marketplace.ErrDuplicatePackage):
		respond.Error(w, http.StatusConflict, "duplicate_package", "Duplicate package", "A package with that name already exists.")
	case errors.Is(err, marketplace.ErrTierChangeBlocked):
		respond.Error(w, http.StatusConflict, "tier_change_blocked", "Tier change blocked", "Cannot change package tier while active entitlements exist.")
	case errors.Is(err, marketplace.ErrNotFound):
		respond.Error(w, http.StatusNotFound, "package_not_found", "Package not found", "No package exists with that ID.")
	default:
		slog.Error("admin.package."+action, "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not process package.")
	}
}

func mapPackageItem(item marketplace.AdminPackage) adminPackageItem {
	return adminPackageItem{
		ID:                 item.ID.String(),
		Name:               item.Name,
		Description:        item.Description,
		PriceCents:         item.PriceCents,
		Currency:           item.Currency,
		AccessDurationDays: item.AccessDurationDays,
		ContactUnlockLimit: item.ContactUnlockLimit,
		PermittedFeatures:  item.PermittedFeatures,
		PackageType:        item.PackageType,
		Active:             item.Active,
		CreatedAt:          item.CreatedAt.Format("2006-01-02T15:04:05Z"),
		UpdatedAt:          item.UpdatedAt.Format("2006-01-02T15:04:05Z"),
	}
}
