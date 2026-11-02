package httpapi

import (
	"context"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5/middleware"

	"hrassistant/api/internal/counties"
	"hrassistant/api/internal/httpapi/respond"
)

type countyLister interface {
	List(ctx context.Context) ([]counties.County, error)
}

func listCounties(lister countyLister) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		items, err := lister.List(r.Context())
		if err != nil {
			slog.Error("list counties", "err", err, "request_id", middleware.GetReqID(r.Context()))
			respond.Error(w, http.StatusInternalServerError, "internal", "Internal error", "Counties could not be loaded.")
			return
		}
		body := make([]countyJSON, 0, len(items))
		for _, item := range items {
			body = append(body, countyJSON{ID: item.ID, Code: item.Code, Name: item.Name})
		}
		respond.JSON(w, http.StatusOK, body)
	}
}

type countyJSON struct {
	ID   string `json:"id"`
	Code string `json:"code"`
	Name string `json:"name"`
}
