# Architecture

Phase 0 architecture for HRAssistant. Later phases add services beside this shape. They should not bypass it.

## System shape

```text
Browser
  │
  │  pages, CSS Modules, Clerk session
  ▼
apps/web (Next.js)
  │
  │  Authorization: Bearer <Clerk session JWT>
  ▼
apps/api (Go, Chi)
  │  verify JWT with Clerk JWKS
  │  load internal user and roles from PostgreSQL
  ▼
PostgreSQL
```

The browser never decides a person's role. Clerk proves identity. PostgreSQL stores the HRAssistant user and that user's roles.

## Responsibilities

**Next.js** renders pages, starts Clerk sign-in, and calls the Go API with the session token. It does not calculate listing fees, activate listings, or decide who may see a national ID. Those rules will live in Go.

**Go API** validates input, checks the JWT, applies business rules, and reads or writes PostgreSQL. HTTP handlers do not contain those rules. A handler parses the request, calls a service, and writes a response.

**PostgreSQL** stores users, roles, webhook receipts, and reference data such as counties. In development that database is a Neon project. The API reaches it with the direct connection string in `DATABASE_URL`.

## Request path for a protected call

1. The person signs in with Clerk.
2. A Next.js server component asks Clerk for a session token.
3. The browser's server-side fetch sends `Authorization: Bearer <token>` to `GET /v1/me`.
4. Go fetches Clerk's public keys from `CLERK_JWKS_URL` and checks the token signature, expiry, and issuer.
5. The subject (`sub`) is the Clerk user id. The user service upserts a row in `users`.
6. The service loads `user_roles`. Staff and admin are never inserted on this path.
7. The handler returns the user and roles as JSON.

If the token is missing or invalid, the response is `401` with code `unauthorized`. If the account status is `deleted` or `suspended`, the response is `403`. If Clerk is not configured, protected routes return `503` with code `auth_not_configured` instead of pretending the call succeeded.

## Role check

`GET /v1/admin/ping` calls the same authentication steps, then requires the `admin` role. The check is a Go function, `Authorize`, used by the handler. Tests cover that function without a database.

There is no HTTP endpoint that lets a person grant themselves `staff` or `admin`.

## Clerk webhooks

Clerk can also send `user.created`, `user.updated`, and `user.deleted` to `POST /v1/webhooks/clerk`.

The handler:

1. Limits the body size.
2. Verifies the Svix signature with `CLERK_WEBHOOK_SECRET`.
3. Stores the Svix event id. A repeated id returns `204` and does not write the user again.
4. Creates or updates the user, or marks the user `deleted`.

Email on the session token is optional. The webhook is the reliable place Clerk sends the primary email. Until a webhook is configured, `/v1/me` can show a user with an empty email. That is expected.

If `CLERK_WEBHOOK_SECRET` is empty, the webhook route returns `503`. It does not accept unsigned events.

## Database

Migrations live in `apps/api/migrations` and are applied with Goose.

`apps/api/sqlc/schema.sql` is the current schema snapshot used to generate typed Go query code. When you add a migration, update the snapshot and run:

```powershell
cd apps/api
go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.30.0 generate
```

Generated code is committed in `apps/api/internal/db/sqlc` so the API builds without running sqlc first.

County rows are reference data. They are inserted by the migration. The application does not invent counties at runtime.

## Errors and logs

Error responses follow a small RFC 7807 problem shape:

```json
{
  "type": "about:blank",
  "title": "Unauthorized",
  "status": 401,
  "detail": "A valid session token is required.",
  "code": "unauthorized"
}
```

`code` is the stable value clients should branch on. `detail` can change.

Each request gets an id. Logs are JSON written to standard output. Logs include the method, path, status, and duration. They do not include the Authorization header, webhook body, or national ID data.

## Rate limiting

`/v1/me`, `/v1/admin/ping`, and the Clerk webhook are limited per client IP in memory. This protects a single API process. It does not coordinate across several servers. A shared limiter can wait until the API runs as more than one process.

## Background jobs

No worker runs in Phase 0. River will be introduced when a phase has a real background task, such as payment reconciliation.
