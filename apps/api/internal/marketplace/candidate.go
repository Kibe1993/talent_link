package marketplace

import (
	"time"

	"github.com/google/uuid"
)

// CandidateProfile is the marketplace candidate profile.
type CandidateProfile struct {
	ID                 uuid.UUID
	UserID             uuid.UUID
	Name               string
	Headline           string
	Field              string
	Years              int32
	Bio                string
	Skills             []string
	Phone              string
	Email              string
	ProfileStatus      string
	Visibility         string
	VerificationStatus string
	PremiumCategory    string
	ProfileCompletion  int32
	CreatedAt          time.Time
	UpdatedAt          time.Time
}

// CandidateActivity is the activity stat block for the candidate dashboard.
type CandidateActivity struct {
	ProfileViews   int32
	ShortlistedBy  int32
	UnreadMessages int32
	Applications   int32
}

// CandidateDashboardAggregate is the response shape for GET /v1/candidates/dashboard.
type CandidateDashboardAggregate struct {
	ProfileCompletion int32
	Status            string
	IsVerified        bool
	Plan              *string
	Activity          CandidateActivity
}

// CandidateProfileResponse is the tier-gated response shape for GET /v1/candidates/:id.
type CandidateProfileResponse struct {
	ID                string   `json:"id"`
	FullName          string   `json:"fullName"`
	Occupation        string   `json:"occupation"`
	Industry          string   `json:"industry"`
	County            string   `json:"county"`
	ExperienceYears   int32    `json:"experienceYears"`
	Bio               string   `json:"bio"`
	Skills            []string `json:"skills"`
	ProfileCompletion int32    `json:"profileCompletion"`
	IsVerified        bool     `json:"isVerified"`
	Phone             *string  `json:"phone"`
	Email             *string  `json:"email"`
	Status            *string  `json:"status,omitempty"`
}
