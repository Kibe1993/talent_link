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
| `403 forbidden` on admin ping | The user has no `admin` role | This is the correct result until you insert the role |
| Webhook `401` | Svix signature failed | Use the signing secret from the matching Clerk endpoint |
| Webhook `503` | `CLERK_WEBHOOK_SECRET` is empty | Set it before exposing the route |

Clerk webhooks cannot reach `localhost` from the public internet. Use the Clerk dashboard's local webhook forwarding, or a tunnel you control, when you want to test `user.created`. Signature verification still applies.

## Monitoring

Phase 0 logs JSON lines to the API terminal. There is no hosted metrics service yet. Watch for `"msg":"request"` with status `5xx`.

## Incident response

For a local development incident, stop the API process, fix configuration or data, and start it again. Do not put production secrets in this repository.

Production incident response, hosting rollback, and breach notification will be expanded before launch. Legal review of the Kenya Data Protection Act process is still required before real personal data is collected.
