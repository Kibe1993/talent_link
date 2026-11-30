package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/google/uuid"

	"hrassistant/api/internal/httpapi/respond"
	"hrassistant/api/internal/marketplace"
)

type candidateProfileGetter interface {
	GetByID(ctx context.Context, id uuid.UUID, viewerID *uuid.UUID, viewerRole string) (marketplace.CandidateProfileResponse, error)
}

type candidateDashboardGetter interface {
	GetDashboardAggregate(ctx context.Context, userID uuid.UUID) (marketplace.CandidateDashboardAggregate, error)
}

type candidatesHandler struct {
	getter    candidateProfileGetter
	dashboard candidateDashboardGetter
	views     profileViewRecorder
}

func NewCandidatesHandler(g candidateProfileGetter, d candidateDashboardGetter, pv profileViewRecorder) *candidatesHandler {
	return &candidatesHandler{getter: g, dashboard: d, views: pv}
}

func (h *candidatesHandler) getByID(w http.ResponseWriter, r *http.Request) {
	start := time.Now()
	reqID := middleware.GetReqID(r.Context())

	idStr := chi.URLParam(r, "id")
	candidateID, err := uuid.Parse(idStr)
	if err != nil {
		respond.InvalidID(w, "The candidate id must be a valid UUID.")
		return
	}

	var viewerID *uuid.UUID
	viewerRole := ""
	if profile, ok := principalFrom(r.Context()); ok {
		uid := profile.User.ID
		viewerID = &uid
		for _, role := range profile.Roles {
			if role == "employer" || role == "admin" || role == "candidate" {
				viewerRole = role
				break
			}
		}
	}

	resp, err := h.getter.GetByID(r.Context(), candidateID, viewerID, viewerRole)
	if err != nil {
		if errors.Is(err, marketplace.ErrNotFound) {
			respond.Error(w, http.StatusNotFound, "candidate_not_found", "Candidate not found", "The candidate profile was not found.")
			return
		}
		slog.Error("candidate.get_by_id_failed", "err", err, "request_id", reqID)
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "The candidate profile could not be loaded.")
		return
	}

	if viewerRole == "employer" && viewerID != nil {
		go func() {
			ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			defer cancel()
			_ = h.views.RecordProfileView(ctx, *viewerID, candidateID, "employer")
		}()
	}

	respond.JSON(w, http.StatusOK, resp)
	slog.Info("candidate.profile.fetch", "candidate_id", candidateID, "viewer_role", viewerRole, "latency_ms", time.Since(start).Milliseconds())
}

type candidateDashboardActivity struct {
	ProfileViews   int32 `json:"profileViews"`
	ShortlistedBy  int32 `json:"shortlistedBy"`
	UnreadMessages int32 `json:"unreadMessages"`
	Applications   int32 `json:"applications"`
}

type candidateDashboardResponse struct {
	ProfileCompletion int32                      `json:"profileCompletion"`
	Status            string                     `json:"status"`
	IsVerified        bool                       `json:"isVerified"`
	Plan              *string                    `json:"plan"`
	Activity          candidateDashboardActivity `json:"activity"`
}

func (h *candidatesHandler) getDashboard(w http.ResponseWriter, r *http.Request) {
	start := time.Now()
	reqID := middleware.GetReqID(r.Context())

	profile, ok := principalFrom(r.Context())
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
		return
	}

	agg, err := h.dashboard.GetDashboardAggregate(r.Context(), profile.User.ID)
	if err != nil {
		if errors.Is(err, marketplace.ErrNotFound) {
			respond.Error(w, http.StatusNotFound, "profile_not_found", "Profile not found", "The candidate profile was not found.")
			return
		}
		slog.Error("candidate.dashboard_failed", "err", err, "request_id", reqID)
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "The dashboard could not be loaded.")
		return
	}

	respond.JSON(w, http.StatusOK, candidateDashboardResponse{
		ProfileCompletion: agg.ProfileCompletion,
		Status:            agg.Status,
		IsVerified:        agg.IsVerified,
		Plan:              agg.Plan,
		Activity: candidateDashboardActivity{
			ProfileViews:   agg.Activity.ProfileViews,
			ShortlistedBy:  agg.Activity.ShortlistedBy,
			UnreadMessages: agg.Activity.UnreadMessages,
			Applications:   agg.Activity.Applications,
		},
	})
	slog.Info("dashboard.fetch", "user_id", profile.User.ID, "role", "candidate", "latency_ms", time.Since(start).Milliseconds())
}
