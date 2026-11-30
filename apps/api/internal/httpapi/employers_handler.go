package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5/middleware"
	"github.com/google/uuid"

	"hrassistant/api/internal/httpapi/respond"
	"hrassistant/api/internal/marketplace"
)

type employerDashboardGetter interface {
	GetDashboardAggregate(ctx context.Context, userID uuid.UUID) (marketplace.EmployerDashboardAggregate, error)
}

type employerAnalyticsGetter interface {
	GetAnalytics(ctx context.Context, userID uuid.UUID) (marketplace.EmployerAnalyticsAggregate, error)
}

type employerTrendsGetter interface {
	GetTrends(ctx context.Context, userID uuid.UUID, period string) (marketplace.TrendsData, error)
}

type employersHandler struct {
	dashboard employerDashboardGetter
	analytics employerAnalyticsGetter
	trends    employerTrendsGetter
}

func NewEmployersHandler(d employerDashboardGetter, a employerAnalyticsGetter, t employerTrendsGetter) *employersHandler {
	return &employersHandler{dashboard: d, analytics: a, trends: t}
}

type activeEntitlementJSON struct {
	Tier             string `json:"tier"`
	UnlocksUsed      int32  `json:"unlocksUsed"`
	UnlocksRemaining *int32 `json:"unlocksRemaining"`
	DaysRemaining    int32  `json:"daysRemaining"`
	ExpiresAt        string `json:"expiresAt"`
}

type paymentJSON struct {
	ID          string `json:"id"`
	AmountCents int32  `json:"amountCents"`
	Status      string `json:"status"`
	CreatedAt   string `json:"createdAt"`
}

type employerDashboardResponse struct {
	SavedCandidatesCount  int32                  `json:"savedCandidatesCount"`
	UnlockedContactsCount int32                  `json:"unlockedContactsCount"`
	JobListingsCount      int32                  `json:"jobListingsCount"`
	ActiveEntitlement     *activeEntitlementJSON `json:"activeEntitlement"`
	RecentPayments        []paymentJSON          `json:"recentPayments"`
}

func (h *employersHandler) getDashboard(w http.ResponseWriter, r *http.Request) {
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
			respond.Error(w, http.StatusNotFound, "profile_not_found", "Profile not found", "The employer profile was not found.")
			return
		}
		slog.Error("employer.dashboard_failed", "err", err, "request_id", reqID)
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "The dashboard could not be loaded.")
		return
	}

	respond.JSON(w, http.StatusOK, employerDashboardResponse{
		SavedCandidatesCount:  agg.SavedCandidatesCount,
		UnlockedContactsCount: agg.UnlockedContactsCount,
		JobListingsCount:      agg.JobListingsCount,
		ActiveEntitlement:     toEntitlementJSON(agg.ActiveEntitlement),
		RecentPayments:        toPaymentsJSON(agg.RecentPayments),
	})
	slog.Info("dashboard.fetch", "user_id", profile.User.ID, "role", "employer", "latency_ms", time.Since(start).Milliseconds())
}

type analyticsOverviewJSON struct {
	ViewedProfiles        int32  `json:"viewedProfiles"`
	ShortlistedCandidates int32  `json:"shortlistedCandidates"`
	ContactUnlocks        int32  `json:"contactUnlocks"`
	UnlocksRemaining      *int32 `json:"unlocksRemaining"`
}

type accessUsageJSON struct {
	Tier             string `json:"tier"`
	DaysRemaining    int32  `json:"daysRemaining"`
	UnlocksUsed      int32  `json:"unlocksUsed"`
	UnlocksRemaining *int32 `json:"unlocksRemaining"`
	ExpiresAt        string `json:"expiresAt"`
}

type employerAnalyticsResponse struct {
	Overview       analyticsOverviewJSON `json:"overview"`
	AccessUsage    *accessUsageJSON      `json:"accessUsage"`
	RecentPayments []paymentJSON         `json:"recentPayments"`
}

func (h *employersHandler) getAnalytics(w http.ResponseWriter, r *http.Request) {
	start := time.Now()
	reqID := middleware.GetReqID(r.Context())

	profile, ok := principalFrom(r.Context())
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
		return
	}

	agg, err := h.analytics.GetAnalytics(r.Context(), profile.User.ID)
	if err != nil {
		if errors.Is(err, marketplace.ErrNotFound) {
			respond.Error(w, http.StatusNotFound, "profile_not_found", "Profile not found", "The employer profile was not found.")
			return
		}
		slog.Error("employer.analytics_failed", "err", err, "request_id", reqID)
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "The analytics could not be loaded.")
		return
	}

	var usage *accessUsageJSON
	if agg.AccessUsage != nil {
		usage = &accessUsageJSON{
			Tier:             agg.AccessUsage.Tier,
			DaysRemaining:    agg.AccessUsage.DaysRemaining,
			UnlocksUsed:      agg.AccessUsage.UnlocksUsed,
			UnlocksRemaining: agg.AccessUsage.UnlocksRemaining,
			ExpiresAt:        agg.AccessUsage.ExpiresAt.UTC().Format("2006-01-02T15:04:05Z07:00"),
		}
	}

	respond.JSON(w, http.StatusOK, employerAnalyticsResponse{
		Overview: analyticsOverviewJSON{
			ViewedProfiles:        agg.Overview.ViewedProfiles,
			ShortlistedCandidates: agg.Overview.ShortlistedCandidates,
			ContactUnlocks:        agg.Overview.ContactUnlocks,
			UnlocksRemaining:      agg.Overview.UnlocksRemaining,
		},
		AccessUsage:    usage,
		RecentPayments: toPaymentsJSON(agg.RecentPayments),
	})
	slog.Info("analytics.fetch", "user_id", profile.User.ID, "latency_ms", time.Since(start).Milliseconds())
}

type trendPointJSON struct {
	Date  string `json:"date"`
	Count int32  `json:"count"`
}

type trendsResponse struct {
	Searches []trendPointJSON `json:"searches"`
	Saves    []trendPointJSON `json:"saves"`
	Unlocks  []trendPointJSON `json:"unlocks"`
}

func (h *employersHandler) getTrends(w http.ResponseWriter, r *http.Request) {
	start := time.Now()
	reqID := middleware.GetReqID(r.Context())

	profile, ok := principalFrom(r.Context())
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
		return
	}

	period := r.URL.Query().Get("period")
	if period == "" {
		period = "30d"
	}
	if period != "30d" && period != "90d" && period != "all" {
		respond.Error(w, http.StatusBadRequest, "invalid_period", "Invalid period", "The period must be one of: 30d, 90d, all.")
		return
	}

	data, err := h.trends.GetTrends(r.Context(), profile.User.ID, period)
	if err != nil {
		if errors.Is(err, marketplace.ErrNotFound) {
			respond.Error(w, http.StatusNotFound, "profile_not_found", "Profile not found", "The employer profile was not found.")
			return
		}
		slog.Error("employer.trends_failed", "err", err, "request_id", reqID)
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "The trends could not be loaded.")
		return
	}

	respond.JSON(w, http.StatusOK, trendsResponse{
		Searches: toTrendJSON(data.Searches),
		Saves:    toTrendJSON(data.Saves),
		Unlocks:  toTrendJSON(data.Unlocks),
	})
	slog.Info("analytics.trends.fetch", "user_id", profile.User.ID, "period", period, "latency_ms", time.Since(start).Milliseconds())
}

func toEntitlementJSON(e *marketplace.ActiveEntitlementSummary) *activeEntitlementJSON {
	if e == nil {
		return nil
	}
	return &activeEntitlementJSON{
		Tier:             e.Tier,
		UnlocksUsed:      e.UnlocksUsed,
		UnlocksRemaining: e.UnlocksRemaining,
		DaysRemaining:    e.DaysRemaining,
		ExpiresAt:        e.ExpiresAt.UTC().Format("2006-01-02T15:04:05Z07:00"),
	}
}

func toPaymentsJSON(payments []marketplace.PaymentSummary) []paymentJSON {
	items := make([]paymentJSON, 0, len(payments))
	for _, p := range payments {
		items = append(items, paymentJSON{
			ID:          p.ID,
			AmountCents: p.AmountCents,
			Status:      p.Status,
			CreatedAt:   p.CreatedAt.UTC().Format("2006-01-02T15:04:05Z07:00"),
		})
	}
	return items
}

func toTrendJSON(points []marketplace.TrendPoint) []trendPointJSON {
	items := make([]trendPointJSON, 0, len(points))
	for _, p := range points {
		items = append(items, trendPointJSON{Date: p.Date, Count: p.Count})
	}
	return items
}
