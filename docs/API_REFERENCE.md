# API Reference

## Go API

Routes are registered in `apps/api/internal/httpapi/router.go`.

| Method | Path | Auth | Behavior |
|---|---|---|---|
| `GET` | `/health` | No | Process liveness |
| `GET` | `/ready` | No | Readiness including database ping |
| `GET` | `/v1/counties` | No | County reference data from PostgreSQL |
| `GET` | `/v1/me` | Clerk session | Upsert authenticated identity and return database roles |
| `GET` | `/v1/admin/ping` | Clerk session + database admin role | Admin authorization probe |
| `POST` | `/v1/webhooks/clerk` | Svix signature | Idempotent Clerk identity event handling |

Errors use the RFC 7807-like response documented in `docs/ARCHITECTURE.md`.

## Marketplace web operations

Marketplace account, profile, search, package, and job operations currently use Next.js server actions and `apps/web/lib/marketplace/store.ts`, not the Go API. The `/api/payments/mpesa` route receives provider callbacks. The full HTTP API reference/OpenAPI for marketplace functionality does not exist yet.
