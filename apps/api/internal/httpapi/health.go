package httpapi

import (
	"context"
	"net/http"

	"hrassistant/api/internal/httpapi/respond"
)

type databasePinger interface {
	Ping(ctx context.Context) error
}

func health(w http.ResponseWriter, _ *http.Request) {
	respond.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func ready(db databasePinger) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if db == nil || db.Ping(r.Context()) != nil {
			respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "PostgreSQL did not respond.")
			return
		}
		respond.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
	}
}
