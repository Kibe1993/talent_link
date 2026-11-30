package httpapi

import (
	"context"
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5/middleware"
	"github.com/google/uuid"

	"hrassistant/api/internal/httpapi/respond"
	"hrassistant/api/internal/marketplace"
)

type profileViewRecorder interface {
	RecordProfileView(ctx context.Context, viewerID, candidateID uuid.UUID, viewerRole string) error
}

type searchEventRecorder interface {
	RecordSearchEvent(ctx context.Context, employerID uuid.UUID, query string, filters any, resultCount int32) error
}

type employerResolver interface {
	GetByUserID(ctx context.Context, userID uuid.UUID) (marketplace.EmployerProfile, error)
}

type eventsHandler struct {
	profileViews profileViewRecorder
	searchEvents searchEventRecorder
	employer     employerResolver
}

func NewEventsHandler(pv profileViewRecorder, se searchEventRecorder, er employerResolver) *eventsHandler {
	return &eventsHandler{profileViews: pv, searchEvents: se, employer: er}
}

type profileViewRequest struct {
	CandidateID string `json:"candidateId"`
}

func (h *eventsHandler) recordProfileView(w http.ResponseWriter, r *http.Request) {
	reqID := middleware.GetReqID(r.Context())
	profile, ok := principalFrom(r.Context())
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
		return
	}
	var body profileViewRequest
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		respond.InvalidBody(w, "The request body is not valid JSON.")
		return
	}
	candidateID, err := uuid.Parse(body.CandidateID)
	if err != nil {
		respond.InvalidBody(w, "The candidateId must be a valid UUID.")
		return
	}
	if err := h.profileViews.RecordProfileView(r.Context(), profile.User.ID, candidateID, "employer"); err != nil {
		_ = reqID
	}
	w.WriteHeader(http.StatusNoContent)
}

type searchEventRequest struct {
	Query       string         `json:"query"`
	Filters     map[string]any `json:"filters"`
	ResultCount int32          `json:"resultCount"`
}

func (h *eventsHandler) recordSearch(w http.ResponseWriter, r *http.Request) {
	profile, ok := principalFrom(r.Context())
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
		return
	}
	var body searchEventRequest
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		respond.InvalidBody(w, "The request body is not valid JSON.")
		return
	}
	if body.Query == "" {
		respond.InvalidBody(w, "The query must not be empty.")
		return
	}
	if len(body.Query) > 200 {
		respond.InvalidBody(w, "The query must be at most 200 characters.")
		return
	}
	if len(body.Filters) > 10 {
		respond.InvalidBody(w, "The filters map must have at most 10 keys.")
		return
	}
	if body.ResultCount < 0 {
		respond.InvalidBody(w, "The resultCount must be non-negative.")
		return
	}
	employerID, err := h.employer.GetByUserID(r.Context(), profile.User.ID)
	if err != nil {
		respond.Error(w, http.StatusNotFound, "profile_not_found", "Employer profile not found", "The employer profile could not be found.")
		return
	}
	_ = h.searchEvents.RecordSearchEvent(r.Context(), employerID.ID, body.Query, body.Filters, body.ResultCount)
	w.WriteHeader(http.StatusNoContent)
}
