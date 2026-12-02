# Environment Variables

## Required

| Variable | Description |
|---|---|
| `DATABASE_URL` | Neon PostgreSQL connection string. Must use the direct host (not `-pooler`), `postgres`/`postgresql` scheme, and `sslmode=require` for non-localhost. |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key (browser-safe). |
| `CLERK_SECRET_KEY` | Clerk backend secret key (server-only). |
| `CLERK_WEBHOOK_SECRET` | Svix webhook signing secret for Clerk event verification. |
| `WEB_ORIGIN` | Comma-separated allowlist of origins permitted by CORS (e.g., `https://talentlink-six.vercel.app`). |

## Optional

| Variable | Description |
|---|---|
| `UPSTASH_REDIS_REST_URL` | Upstash Redis REST URL for distributed rate limiting. Falls back to in-memory limiter when absent (dev only). |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST token. |
| `CLERK_JWKS_URL` | Clerk JWKS URL for JWT verification override. |
| `CLERK_ISSUER` | Clerk JWT issuer claim. |
| `CLERK_AUTHORIZED_PARTIES` | Comma-separated authorized parties for JWT `azp` claim validation. |

## Removed (Go backend)

These variables were used by the Go backend and are no longer required:

| Variable | Was |
|---|---|
| `API_URL` | Go API base URL (Next.js now calls same-origin Route Handlers). |
| `NEXT_PUBLIC_API_URL` | Browser-facing Go API base URL. |
| `MARKETPLACE_API_BASE_URL` | Marketplace Go API base URL. |
| `MARKETPLACE_SOURCE` | Toggle between `json` and `api` data sources (API is now the only source). |
| `PORT` / `API_PORT` | Go server port. |