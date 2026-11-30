package users

import (
	"context"

	"github.com/google/uuid"

	"hrassistant/api/internal/auth"
)

// Repository persists users, roles, and webhook receipts.
type Repository interface {
	UpsertUser(ctx context.Context, clerkUserID string, email *string) (User, error)
	ListRoles(ctx context.Context, userID string) ([]string, error)
	ConsumeWebhook(ctx context.Context, change WebhookChange) (duplicate bool, err error)
	InsertRole(ctx context.Context, userID uuid.UUID, role string) error
}

// AdminAssigner provisions admin roles atomically.
type AdminAssigner interface {
	AssignAdminRole(ctx context.Context, clerkUserID string, email *string) (User, error)
}

// Service applies account rules on top of the repository.
type Service struct {
	repo  Repository
	admin AdminAssigner
}

func NewService(repo Repository) *Service {
	return &Service{repo: repo}
}

// SetAdminAssigner wires the transactional admin assignment implementation.
func (s *Service) SetAdminAssigner(a AdminAssigner) {
	s.admin = a
}

// Sync creates or refreshes the local user for a verified Clerk identity.
// It never grants staff or admin. A deleted or suspended account cannot continue.
func (s *Service) Sync(ctx context.Context, identity auth.Identity) (Profile, error) {
	if identity.ClerkUserID == "" {
		return Profile{}, auth.ErrUnauthenticated
	}
	user, err := s.repo.UpsertUser(ctx, identity.ClerkUserID, optionalEmail(identity.Email))
	if err != nil {
		return Profile{}, err
	}
	if user.Status != StatusActive {
		return Profile{}, ErrInactive
	}
	roles, err := s.repo.ListRoles(ctx, user.ID.String())
	if err != nil {
		return Profile{}, err
	}
	if roles == nil {
		roles = []string{}
	}
	return Profile{User: user, Roles: roles}, nil
}

// ApplyWebhook stores a verified Clerk event once and applies the matching account change.
func (s *Service) ApplyWebhook(ctx context.Context, eventID, eventType, clerkUserID, email string) error {
	if eventID == "" || eventType == "" {
		return ErrInvalidEvent
	}
	action := ActionIgnore
	switch eventType {
	case "user.created", "user.updated":
		action = ActionUpsert
	case "user.deleted":
		action = ActionDelete
	}
	if action != ActionIgnore && clerkUserID == "" {
		return ErrInvalidEvent
	}
	duplicate, err := s.repo.ConsumeWebhook(ctx, WebhookChange{
		EventID:     eventID,
		EventType:   eventType,
		Action:      action,
		ClerkUserID: clerkUserID,
		Email:       optionalEmail(email),
	})
	if err != nil {
		return err
	}
	if duplicate {
		return ErrDuplicateEvent
	}
	return nil
}

func optionalEmail(email string) *string {
	if email == "" {
		return nil
	}
	return &email
}

// AssignAdminRole upserts the user and grants the admin role atomically.
// It delegates to the AdminAssigner (Postgres transaction).
func (s *Service) AssignAdminRole(ctx context.Context, clerkUserID string, email *string) (User, error) {
	if clerkUserID == "" {
		return User{}, ErrInvalidRequest
	}
	if s.admin == nil {
		return User{}, ErrInvalidRequest
	}
	return s.admin.AssignAdminRole(ctx, clerkUserID, email)
}
