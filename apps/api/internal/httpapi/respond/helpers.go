package respond

import (
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

const (
	defaultLimit = 20
	maxLimit     = 100
)

type Pagination struct {
	Limit  int
	Cursor string
}

func ParsePagination(r *http.Request) Pagination {
	limit := defaultLimit
	if raw := r.URL.Query().Get("limit"); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 && parsed <= maxLimit {
			limit = parsed
		}
	}
	cursor := r.URL.Query().Get("cursor")
	return Pagination{Limit: limit, Cursor: cursor}
}

func ParseUUIDParam(r *http.Request, name string) (uuid.UUID, bool) {
	raw := chi.URLParam(r, name)
	if raw == "" {
		return uuid.Nil, false
	}
	id, err := uuid.Parse(raw)
	if err != nil {
		return uuid.Nil, false
	}
	return id, true
}

func InvalidBody(w http.ResponseWriter, detail string) {
	Error(w, http.StatusBadRequest, "invalid_body", "Invalid request body", detail)
}

func InvalidID(w http.ResponseWriter, detail string) {
	Error(w, http.StatusBadRequest, "invalid_id", "Invalid identifier", detail)
}

type AdminPagination struct {
	Page     int
	PageSize int
}

func ParseAdminPagination(r *http.Request) AdminPagination {
	page := 1
	pageSize := 20
	if raw := r.URL.Query().Get("page"); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed >= 1 {
			page = parsed
		}
	}
	if raw := r.URL.Query().Get("pageSize"); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed >= 1 {
			pageSize = parsed
		}
	}
	if pageSize > 100 {
		pageSize = 100
	}
	return AdminPagination{Page: page, PageSize: pageSize}
}

func (p AdminPagination) Offset() int {
	return (p.Page - 1) * p.PageSize
}
