package users

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	db "hrassistant/api/internal/db/sqlc"
)

// Postgres stores users with sqlc queries.
type Postgres struct {
	pool *pgxpool.Pool
	q    *db.Queries
}

func NewPostgres(pool *pgxpool.Pool, q *db.Queries) *Postgres {
	return &Postgres{pool: pool, q: q}
}

func (p *Postgres) UpsertUser(ctx context.Context, clerkUserID string, email *string) (User, error) {
	row, err := p.q.UpsertUser(ctx, db.UpsertUserParams{
		ClerkUserID: clerkUserID,
		Email:       email,
	})
	if err != nil {
		return User{}, err
	}
	return toUser(row), nil
}

func (p *Postgres) ListRoles(ctx context.Context, userID string) ([]string, error) {
	id, err := uuid.Parse(userID)
	if err != nil {
		return nil, err
	}
	roles, err := p.q.ListRolesByUserID(ctx, id)
	if err != nil {
		return nil, err
	}
	if roles == nil {
		return []string{}, nil
	}
	return roles, nil
}

func (p *Postgres) InsertRole(ctx context.Context, userID uuid.UUID, role string) error {
	return p.q.InsertUserRole(ctx, db.InsertUserRoleParams{UserID: userID, Role: role})
}

// AssignAdminRole upserts the user and inserts the admin role in one transaction.
func (p *Postgres) AssignAdminRole(ctx context.Context, clerkUserID string, email *string) (User, error) {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return User{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	q := p.q.WithTx(tx)
	row, err := q.UpsertUser(ctx, db.UpsertUserParams{
		ClerkUserID: clerkUserID,
		Email:       email,
	})
	if err != nil {
		return User{}, err
	}
	if err := q.InsertUserRole(ctx, db.InsertUserRoleParams{
		UserID: row.ID,
		Role:   RoleAdmin,
	}); err != nil {
		return User{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return User{}, err
	}
	return toUser(row), nil
}

// ConsumeWebhook records the event and the account change in one transaction.
// A repeated event id is a duplicate and does not write the user again.
func (p *Postgres) ConsumeWebhook(ctx context.Context, change WebhookChange) (bool, error) {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	q := p.q.WithTx(tx)
	_, err = q.InsertWebhookEvent(ctx, db.InsertWebhookEventParams{
		ID:        change.EventID,
		EventType: change.EventType,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return true, nil
	}
	if err != nil {
		return false, err
	}

	switch change.Action {
	case ActionUpsert:
		_, err = q.UpsertUser(ctx, db.UpsertUserParams{
			ClerkUserID: change.ClerkUserID,
			Email:       change.Email,
		})
	case ActionDelete:
		err = q.MarkUserDeleted(ctx, change.ClerkUserID)
	}
	if err != nil {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return false, nil
}

func toUser(row db.User) User {
	return User{
		ID:          row.ID,
		ClerkUserID: row.ClerkUserID,
		Email:       row.Email,
		Status:      row.Status,
		CreatedAt:   row.CreatedAt.Time,
		UpdatedAt:   row.UpdatedAt.Time,
	}
}
