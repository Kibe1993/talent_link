-- name: UpsertUser :one
INSERT INTO users (clerk_user_id, email)
VALUES ($1, $2)
ON CONFLICT (clerk_user_id) DO UPDATE
SET
    email = CASE
        WHEN users.status = 'deleted' THEN users.email
        ELSE COALESCE(EXCLUDED.email, users.email)
    END,
    updated_at = CASE
        WHEN users.status = 'deleted' THEN users.updated_at
        ELSE now()
    END
RETURNING id, clerk_user_id, email, status, created_at, updated_at;

-- name: ListRolesByUserID :many
SELECT role
FROM user_roles
WHERE user_id = $1
ORDER BY role;

-- name: MarkUserDeleted :exec
UPDATE users
SET status = 'deleted',
    updated_at = now()
WHERE clerk_user_id = $1
  AND status <> 'deleted';

-- name: InsertWebhookEvent :one
INSERT INTO clerk_webhook_events (id, event_type)
VALUES ($1, $2)
ON CONFLICT (id) DO NOTHING
RETURNING id;

-- name: ListCounties :many
SELECT id, code, name
FROM counties
ORDER BY name;
