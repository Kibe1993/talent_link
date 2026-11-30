package users

import (
	"errors"
	"time"

	"github.com/google/uuid"
)

const (
	StatusActive    = "active"
	StatusSuspended = "suspended"
	StatusDeleted   = "deleted"

	RoleCandidate = "candidate"
	RoleEmployer  = "employer"
	RoleStaff     = "staff"
	RoleAdmin     = "admin"

	ActionUpsert = "upsert"
	ActionDelete = "delete"
	ActionIgnore = "ignore"
)

var (
	ErrInactive       = errors.New("account inactive")
	ErrForbidden      = errors.New("forbidden")
	ErrDuplicateEvent = errors.New("duplicate webhook event")
	ErrInvalidEvent   = errors.New("invalid webhook event")
	ErrInvalidRequest = errors.New("invalid request")
)

// User is the internal account linked to a Clerk user.
type User struct {
	ID          uuid.UUID
	ClerkUserID string
	Email       *string
	Status      string
	CreatedAt   time.Time
	UpdatedAt   time.Time
}

// Profile is the signed-in account plus roles stored in PostgreSQL.
type Profile struct {
	User  User
	Roles []string
}

// WebhookChange is the persistence request for one verified Clerk event.
type WebhookChange struct {
	EventID     string
	EventType   string
	Action      string
	ClerkUserID string
	Email       *string
}

// Authorize reports whether roles contains the required role.
// It is the single role check used by protected handlers.
func Authorize(roles []string, required string) error {
	for _, role := range roles {
		if role == required {
			return nil
		}
	}
	return ErrForbidden
}
