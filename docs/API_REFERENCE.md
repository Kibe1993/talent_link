# API Reference

## Go API

Routes are registered in `apps/api/internal/httpapi/router.go`.

| Method | Path | Auth | Behavior |
|---|---|---|---|
| `GET` | `/health` | No | Process liveness |
| `GET` | `/ready` | No | Readiness including database ping |
| `GET` | `/v1/counties` | No | County reference data from PostgreSQL |
| `GET` | `/v1/me` | Clerk session | Upsert authenticated identity and return database roles |
| `GET` | `/v1/admin/ping` | Clerk session + admin role | Admin authorization probe |
| `POST` | `/v1/admin/admins` | Clerk session + admin role | Provision a new administrator |
| `POST` | `/v1/webhooks/clerk` | Svix signature | Idempotent Clerk identity event handling |

Errors use the RFC 7807-like response documented in `docs/ARCHITECTURE.md`.

## Admin endpoints

### `GET /v1/admin/ping`

Returns `200 {"ok": true}` if the caller has the `admin` role in `user_roles`. Returns `403 forbidden` otherwise. The `requireAdmin` middleware emits audit log events `auth.admin.access.granted` or `auth.admin.access.denied`.

### `POST /v1/admin/admins`

Provisions a new administrator. The caller must already have the `admin` role (verified server-side from `user_roles`).

**Request body:**

```json
{
  "clerkUserId": "string (required)",
  "email": "string (optional)"
}
```

**Responses:**

| Status | Code | Description |
|---|---|---|
| `201` | — | Admin provisioned. Returns `{ id, clerkUserId, email, roles: ["admin"] }` |
| `400` | `invalid_request` | Missing or malformed `clerkUserId` |
| `401` | `unauthorized` | No valid session token |
| `403` | `forbidden` | Caller lacks the admin role |
| `500` | `internal` | Server error during provisioning |

On success, emits `auth.admin.provisioning.granted` with `caller_clerk_user_id`, `target_clerk_user_id`, and `user_id`.

### `GET /v1/me`

Returns the signed-in user's identity and server-verified roles:

```json
{
  "id": "uuid",
  "clerkUserId": "string",
  "email": "string | null",
  "status": "active | suspended | deleted",
  "roles": ["string"]
}
```

The frontend `getViewer` function uses the `roles` array to derive `isAdmin` (`roles.includes("admin")`). This is the server-verified source of admin status — Clerk `publicMetadata` is not consulted.

## `cmd/admin` CLI

The `cmd/admin` CLI provides controlled operator access to admin provisioning. It is invoked explicitly and never runs as a side effect of API startup.

### `bootstrap`

```powershell
go run ./cmd/admin bootstrap --clerk-user-id=<id> [--email=<email>]
```

Upserts the user and grants the `admin` role in one transaction. Idempotent (`ON CONFLICT DO NOTHING`). Requires `DATABASE_URL` in the environment.

### `list`

```powershell
go run ./cmd/admin list
```

Prints all users with the `admin` role (`user_id`, `clerk_user_id`, `email`, `created_at`). Read-only.

## Marketplace web operations

Marketplace account, profile, search, package, and job operations currently use Next.js server actions and `apps/web/lib/marketplace/store.ts`, not the Go API. The `/api/payments/mpesa` route receives provider callbacks. The full HTTP API reference/OpenAPI for marketplace functionality does not exist yet.
