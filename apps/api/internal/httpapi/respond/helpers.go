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
