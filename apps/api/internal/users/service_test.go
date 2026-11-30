package users

import (
	"context"
	"testing"

	"github.com/google/uuid"

	"hrassistant/api/internal/auth"
)

func TestAuthorize(t *testing.T) {
	if err := Authorize([]string{RoleCandidate, RoleAdmin}, RoleAdmin); err != nil {
		t.Fatal(err)
	}
	if err := Authorize([]string{RoleCandidate}, RoleAdmin); err != ErrForbidden {
		t.Fatalf("err = %v", err)
	}
	if err := Authorize(nil, RoleAdmin); err != ErrForbidden {
		t.Fatalf("err = %v", err)
	}
}

func TestSyncDoesNotInventRoles(t *testing.T) {
	store := newMemStore()
	service := NewService(store)
	profile, err := service.Sync(context.Background(), auth.Identity{
		ClerkUserID: "user_1",
		Email:       "ada@example.com",
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(profile.Roles) != 0 {
		t.Fatalf("roles = %#v", profile.Roles)
	}
	if profile.User.Email == nil || *profile.User.Email != "ada@example.com" {
		t.Fatalf("email = %#v", profile.User.Email)
	}
}

func TestSyncRejectsInactiveAccount(t *testing.T) {
	store := newMemStore()
	store.users["user_1"] = User{
		ID:          uuid.New(),
		ClerkUserID: "user_1",
		Status:      StatusDeleted,
	}
	service := NewService(store)
	_, err := service.Sync(context.Background(), auth.Identity{ClerkUserID: "user_1"})
	if err != ErrInactive {
		t.Fatalf("err = %v", err)
	}
}

func TestDuplicateWebhookIsReported(t *testing.T) {
	service := NewService(newMemStore())
	if err := service.ApplyWebhook(context.Background(), "evt_1", "user.created", "user_1", "ada@example.com"); err != nil {
		t.Fatal(err)
	}
	err := service.ApplyWebhook(context.Background(), "evt_1", "user.created", "user_1", "ada@example.com")
	if err != ErrDuplicateEvent {
		t.Fatalf("err = %v", err)
	}
}

func TestDeletedWebhookMarksAccount(t *testing.T) {
	store := newMemStore()
	service := NewService(store)
	if err := service.ApplyWebhook(context.Background(), "evt_1", "user.created", "user_1", "ada@example.com"); err != nil {
		t.Fatal(err)
	}
	if err := service.ApplyWebhook(context.Background(), "evt_2", "user.deleted", "user_1", ""); err != nil {
		t.Fatal(err)
	}
	_, err := service.Sync(context.Background(), auth.Identity{ClerkUserID: "user_1"})
	if err != ErrInactive {
		t.Fatalf("err = %v", err)
	}
}

func TestWebhookRequiresUserID(t *testing.T) {
	service := NewService(newMemStore())
	if err := service.ApplyWebhook(context.Background(), "evt_1", "user.created", "", ""); err != ErrInvalidEvent {
		t.Fatalf("err = %v", err)
	}
}

func TestAssignAdminRoleRejectsEmptyClerkID(t *testing.T) {
	store := newMemStore()
	service := NewService(store)
	service.SetAdminAssigner(store)
	_, err := service.AssignAdminRole(context.Background(), "", nil)
	if err != ErrInvalidRequest {
		t.Fatalf("err = %v", err)
	}
}

func TestAssignAdminRoleGrantsAdmin(t *testing.T) {
	store := newMemStore()
	service := NewService(store)
	service.SetAdminAssigner(store)
	user, err := service.AssignAdminRole(context.Background(), "user_admin", strPtr("admin@example.com"))
	if err != nil {
		t.Fatal(err)
	}
	roles, err := store.ListRoles(context.Background(), user.ID.String())
	if err != nil {
		t.Fatal(err)
	}
	if err := Authorize(roles, RoleAdmin); err != nil {
		t.Fatalf("roles = %#v", roles)
	}
}

func TestAssignAdminRoleIdempotent(t *testing.T) {
	store := newMemStore()
	service := NewService(store)
	service.SetAdminAssigner(store)
	_, _ = service.AssignAdminRole(context.Background(), "user_admin", nil)
	_, err := service.AssignAdminRole(context.Background(), "user_admin", nil)
	if err != nil {
		t.Fatalf("second call err = %v", err)
	}
}

func strPtr(s string) *string { return &s }

type memStore struct {
	users  map[string]User
	roles  map[string][]string
	events map[string]struct{}
}

func newMemStore() *memStore {
	return &memStore{
		users:  map[string]User{},
		roles:  map[string][]string{},
		events: map[string]struct{}{},
	}
}

func (m *memStore) UpsertUser(_ context.Context, clerkUserID string, email *string) (User, error) {
	user, ok := m.users[clerkUserID]
	if !ok {
		user = User{ID: uuid.New(), ClerkUserID: clerkUserID, Status: StatusActive}
	}
	if user.Status != StatusDeleted && email != nil {
		user.Email = email
	}
	m.users[clerkUserID] = user
	return user, nil
}

func (m *memStore) ListRoles(_ context.Context, userID string) ([]string, error) {
	roles := m.roles[userID]
	if roles == nil {
		return []string{}, nil
	}
	return roles, nil
}

func (m *memStore) ConsumeWebhook(_ context.Context, change WebhookChange) (bool, error) {
	if _, exists := m.events[change.EventID]; exists {
		return true, nil
	}
	m.events[change.EventID] = struct{}{}
	switch change.Action {
	case ActionUpsert:
		_, err := m.UpsertUser(context.Background(), change.ClerkUserID, change.Email)
		return false, err
	case ActionDelete:
		user := m.users[change.ClerkUserID]
		user.ClerkUserID = change.ClerkUserID
		user.Status = StatusDeleted
		if user.ID == uuid.Nil {
			user.ID = uuid.New()
		}
		m.users[change.ClerkUserID] = user
	}
	return false, nil
}
func (m *memStore) InsertRole(_ context.Context, userID uuid.UUID, role string) error {
	for _, r := range m.roles[userID.String()] {
		if r == role {
			return nil
		}
	}
	m.roles[userID.String()] = append(m.roles[userID.String()], role)
	return nil
}

func (m *memStore) AssignAdminRole(ctx context.Context, clerkUserID string, email *string) (User, error) {
	user, err := m.UpsertUser(ctx, clerkUserID, email)
	if err != nil {
		return User{}, err
	}
	if err := m.InsertRole(ctx, user.ID, RoleAdmin); err != nil {
		return User{}, err
	}
	return user, nil
}
