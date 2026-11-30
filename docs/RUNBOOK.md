# Runbook

Phase 0 operations. Payment and upload incidents do not apply yet because those features are not built.

## Local start

1. Confirm `apps/api/.env` has the direct Neon `DATABASE_URL` (`sslmode=require`, host does not contain `-pooler`).
2. Confirm Clerk values are set when you are testing sign-in.
3. Apply migrations (see README).
4. Start `go run ./cmd/api` from `apps/api`.
5. Start `npm run dev --prefix apps/web` from the repository root.

## Health checks

- `GET /health` returns 200 when the process is up. It does not prove the database is reachable.
- `GET /ready` returns 200 only when PostgreSQL answers `SELECT 1`.
- A `503` from `/ready` means the process is up and Neon did not answer. Check the password, `sslmode=require`, and that you used the direct host.

## Rollback of a migration

From `apps/api`, with `DATABASE_URL` set:

```powershell
go run github.com/pressly/goose/v3/cmd/goose@v3.26.0 -dir migrations postgres $env:DATABASE_URL down
```

That runs one down migration. Read the down SQL before you do it. Down drops Phase 0 tables.

## Database backup

Phase 0 backup, after `DATABASE_URL` is loaded from `apps/api/.env`:

```powershell
pg_dump --dbname="$env:DATABASE_URL" -F c -f hrassistant.dump
```

Keep the dump outside the Git repository. Do not commit it. Neon also keeps its own point-in-time history in the Neon dashboard. That history is not a substitute for a dump you have restored yourself.

## Database restore

Restore into a Neon database you are willing to replace:

```powershell
pg_restore --dbname="$env:DATABASE_URL" --clean --if-exists hrassistant.dump
```

Practice this on a disposable local database before relying on it. A backup that has never been restored is an untested backup.

## Authentication troubleshooting

| Symptom | What it means | What to do |
|---|---|---|
| Dashboard says the API is not configured | `CLERK_JWKS_URL` or `CLERK_ISSUER` is empty | Fill both in `apps/api/.env` and restart the API |
| `401 unauthorized` | The token is missing, expired, or the issuer does not match | Sign in again. Compare `CLERK_ISSUER` with the Clerk Frontend API URL |
| `403 account_inactive` | The user status is suspended or deleted | Inspect `users.status` for that `clerk_user_id` |
| `403 forbidden` on admin ping | The user has no `admin` role | Provision the admin role using the bootstrap CLI or provisioning endpoint |
| Webhook `401` | Svix signature failed | Use the signing secret from the matching Clerk endpoint |
| Webhook `503` | `CLERK_WEBHOOK_SECRET` is empty | Set it before exposing the route |

Clerk webhooks cannot reach `localhost` from the public internet. Use the Clerk dashboard's local webhook forwarding, or a tunnel you control, when you want to test `user.created`. Signature verification still applies.

## Administrator provisioning

### Bootstrap (initial admin)

The bootstrap CLI provisions the first administrator account and role. It is an explicitly invoked operator process — it never runs as a side effect of API startup and never hardcodes credentials.

**Prerequisites:**

1. `DATABASE_URL` is set to the direct Neon host (no `-pooler`, `sslmode=require`) in `apps/api/.env` or the environment.
2. The Clerk user already exists in the Clerk dashboard. You need their Clerk user ID (visible in the Clerk dashboard or on the `/dashboard` page).

**Invocation (from `apps/api`):**

```powershell
go run ./cmd/admin bootstrap --clerk-user-id=user_xxx --email=admin@example.com
```

On success, the CLI prints `Admin provisioned: user_id=<uuid>, clerk_user_id=<id>` and emits a structured log event `admin.bootstrap.succeeded`. On any error it emits `admin.bootstrap.failed` and exits with code 1.

**Verification:**

```powershell
go run ./cmd/admin list
```

This prints a table of all users with the `admin` role (`user_id`, `clerk_user_id`, `email`, `created_at`). Confirm the new admin appears.

### Creating additional admins

Once the initial admin exists and is signed in, additional admins can be provisioned through the API endpoint:

```
POST /v1/admin/admins
Authorization: Bearer <admin-session-token>
Content-Type: application/json

{"clerkUserId": "user_yyy", "email": "admin2@example.com"}
```

The endpoint is gated by `requireAdmin` — only an existing server-verified administrator can call it. On success it returns `201` with the created user info. On failure it returns `400` (invalid request), `401` (unauthenticated), or `403` (non-admin caller).

### Inspect before change

Before deploying any frontend role-logic change, run `go run ./cmd/admin list` to catalogue existing admins. This ensures you know who has access before modifying the access surface.

### Safety considerations

- The bootstrap CLI never runs automatically. It requires explicit `go run ./cmd/admin bootstrap ...` invocation.
- No credentials are hardcoded. The CLI reuses `DATABASE_URL` from the environment.
- There is no insecure default admin. No admin exists until one is explicitly provisioned.
- The `ON CONFLICT DO NOTHING` SQL makes both the CLI and endpoint idempotent — running them twice for the same user is safe.

## Monitoring

Phase 0 logs JSON lines to the API terminal. There is no hosted metrics service yet. Watch for `"msg":"request"` with status `5xx`.

## Incident response

For a local development incident, stop the API process, fix configuration or data, and start it again. Do not put production secrets in this repository.

Production incident response, hosting rollback, and breach notification will be expanded before launch. Legal review of the Kenya Data Protection Act process is still required before real personal data is collected.
