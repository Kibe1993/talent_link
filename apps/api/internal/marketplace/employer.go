package marketplace

import (
	"time"

	"github.com/google/uuid"
)

// EmployerProfile is the marketplace employer profile.
type EmployerProfile struct {
	ID               uuid.UUID
	UserID           uuid.UUID
	Organization     string
	About            string
	BusinessEmail    string
	ContactName      string
	ContactTitle     string
	ContactPhone     string
	BusinessLocation string
	Website          string
	AccountStatus    string
	CreatedAt        time.Time
	UpdatedAt        time.Time
}

// ActiveEntitlementSummary is the active entitlement slice of the dashboard aggregate.
type ActiveEntitlementSummary struct {
	Tier             string
	UnlocksUsed      int32
	UnlocksRemaining *int32
	DaysRemaining    int32
	ExpiresAt        time.Time
}

// PaymentSummary is a recent payment line in dashboard/analytics aggregates.
type PaymentSummary struct {
	ID          string
	AmountCents int32
	Status      string
	CreatedAt   time.Time
}

// EmployerDashboardAggregate is the response shape for GET /v1/employers/dashboard.
type EmployerDashboardAggregate struct {
	SavedCandidatesCount  int32
	UnlockedContactsCount int32
	JobListingsCount      int32
	ActiveEntitlement     *ActiveEntitlementSummary
	RecentPayments        []PaymentSummary
}

// EmployerAnalyticsOverview is the overview stat block for the analytics page.
type EmployerAnalyticsOverview struct {
	ViewedProfiles        int32
	ShortlistedCandidates int32
	ContactUnlocks        int32
	UnlocksRemaining      *int32
}

// EmployerAnalyticsAccessUsage is the access package usage block.
type EmployerAnalyticsAccessUsage struct {
	Tier             string
	DaysRemaining    int32
	UnlocksUsed      int32
	UnlocksRemaining *int32
	ExpiresAt        time.Time
}

// EmployerAnalyticsAggregate is the response shape for GET /v1/employers/analytics.
type EmployerAnalyticsAggregate struct {
	Overview       EmployerAnalyticsOverview
	AccessUsage    *EmployerAnalyticsAccessUsage
	RecentPayments []PaymentSummary
}

// TrendPoint is one day in a time series.
type TrendPoint struct {
	Date  string
	Count int32
}

// TrendsData is the response shape for GET /v1/employers/analytics/trends.
type TrendsData struct {
	Searches []TrendPoint
	Saves    []TrendPoint
	Unlocks  []TrendPoint
}
