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

type adminCategoryItem struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Type      string `json:"type"`
	Active    bool   `json:"active"`
	CreatedAt string `json:"createdAt"`
	UpdatedAt string `json:"updatedAt"`
}

type createCategoryRequest struct {
	Name string `json:"name"`
	Type string `json:"type"`
}

type updateCategoryRequest struct {
	Name   string `json:"name"`
	Type   string `json:"type"`
	Active bool   `json:"active"`
}

func (h *adminHandler) listCategories(w http.ResponseWriter, r *http.Request) {
	items, err := h.categoriesSvc.ListCategories(r.Context())
	if err != nil {
		slog.Error("admin.categories.list", "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not list categories.")
		return
	}
	slog.Info("admin.categories.list", "count", len(items), "request_id", middleware.GetReqID(r.Context()))
	result := make([]adminCategoryItem, 0, len(items))
	for _, item := range items {
		result = append(result, mapCategoryItem(item))
	}
	respond.JSON(w, http.StatusOK, map[string]any{"items": result})
}

func (h *adminHandler) createCategory(w http.ResponseWriter, r *http.Request) {
	adminID, ok := adminIDFromContext(r)
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "Admin identity required.")
		return
	}
	var req createCategoryRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respond.InvalidBody(w, "Request body must be valid JSON.")
		return
	}
	if req.Name == "" || (req.Type != "industry" && req.Type != "occupation" && req.Type != "skill") {
		respond.Error(w, http.StatusBadRequest, "validation_failed", "Validation failed", "name required, type must be industry/occupation/skill.")
		return
	}

	cat, err := h.categoriesSvc.CreateCategory(r.Context(), adminID, marketplace.AdminCategory{
		Name: req.Name,
		Type: req.Type,
	})
	if err != nil {
		handleCategoryError(w, r, "create", err)
		return
	}
	slog.Info("admin.category.create", "category_id", cat.ID, "request_id", middleware.GetReqID(r.Context()))
	respond.JSON(w, http.StatusCreated, mapCategoryItem(cat))
}

func (h *adminHandler) updateCategory(w http.ResponseWriter, r *http.Request) {
	id, ok := respond.ParseUUIDParam(r, "id")
	if !ok {
		respond.InvalidID(w, "Category ID must be a valid UUID.")
		return
	}
	adminID, ok := adminIDFromContext(r)
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "Admin identity required.")
		return
	}
	var req updateCategoryRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respond.InvalidBody(w, "Request body must be valid JSON.")
		return
	}

	cat, err := h.categoriesSvc.UpdateCategory(r.Context(), adminID, id, marketplace.AdminCategory{
		Name:   req.Name,
		Type:   req.Type,
		Active: req.Active,
	})
	if err != nil {
		handleCategoryError(w, r, "update", err)
		return
	}
	slog.Info("admin.category.update", "category_id", id, "request_id", middleware.GetReqID(r.Context()))
	respond.JSON(w, http.StatusOK, mapCategoryItem(cat))
}

func (h *adminHandler) deleteCategory(w http.ResponseWriter, r *http.Request) {
	id, ok := respond.ParseUUIDParam(r, "id")
	if !ok {
		respond.InvalidID(w, "Category ID must be a valid UUID.")
		return
	}
	adminID, ok := adminIDFromContext(r)
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "Admin identity required.")
		return
	}
	if err := h.categoriesSvc.DeleteCategory(r.Context(), adminID, id); err != nil {
		switch {
		case errors.Is(err, marketplace.ErrCategoryInUse):
			respond.Error(w, http.StatusConflict, "category_in_use", "Category in use", "Cannot delete a category that is referenced.")
		default:
			slog.Error("admin.category.delete", "err", err, "request_id", middleware.GetReqID(r.Context()))
			respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not delete category.")
		}
		return
	}
	slog.Info("admin.category.delete", "category_id", id, "request_id", middleware.GetReqID(r.Context()))
	w.WriteHeader(http.StatusNoContent)
}

func handleCategoryError(w http.ResponseWriter, r *http.Request, action string, err error) {
	switch {
	case errors.Is(err, marketplace.ErrValidation):
		respond.Error(w, http.StatusBadRequest, "validation_failed", "Validation failed", "Invalid category data.")
	case errors.Is(err, marketplace.ErrDuplicateCategory):
		respond.Error(w, http.StatusConflict, "duplicate_category", "Duplicate category", "A category with that name and type already exists.")
	case errors.Is(err, marketplace.ErrNotFound):
		respond.Error(w, http.StatusNotFound, "category_not_found", "Category not found", "No category exists with that ID.")
	default:
		slog.Error("admin.category."+action, "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not process category.")
	}
}

func mapCategoryItem(item marketplace.AdminCategory) adminCategoryItem {
	return adminCategoryItem{
		ID:        item.ID.String(),
		Name:      item.Name,
		Type:      item.Type,
		Active:    item.Active,
		CreatedAt: item.CreatedAt.Format("2006-01-02T15:04:05Z"),
		UpdatedAt: item.UpdatedAt.Format("2006-01-02T15:04:05Z"),
	}
}
