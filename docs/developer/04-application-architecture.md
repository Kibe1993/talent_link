# Application architecture

## Request paths that exist

Marketplace reads and writes never enter the Go process.

| User action | Code path | Data |
| --- | --- | --- |
| Search or open a profile | Server component calls `lib/marketplace/queries.ts`, which calls `openMarketplace` | `store.json` |
| Save a profile or start payment | Server action in `lib/marketplace/actions.ts` | `store.json` and `uploads/` |
| Download a resume | `app/media/resumes/[id]/route.ts` | uploads, after `canRevealPrivate` |
| PayPal or M-Pesa | `lib/marketplace/providers.ts` from inside the store lock | provider HTTPS, then `store.json` |
| Counties or dashboard | `lib/api.ts` from the page, browser or server fetch to `NEXT_PUBLIC_API_URL` | PostgreSQL via Go |
| Sign in | Clerk modal in the browser. Server later calls `auth()` and `currentUser()` | Clerk, then a user row in `store.json` |

```mermaid
sequenceDiagram
  participant Browser
  participant Next as Next.js server
  participant Store as store.json
  participant Clerk
  Browser->>Next: GET /hire
  Next->>Store: search filters
  Store-->>Next: public cards
  Next-->>Browser: HTML
  Browser->>Clerk: Sign-in modal
  Clerk-->>Browser: session cookie
  Browser->>Next: GET /account
  Next->>Clerk: auth and currentUser
  Next->>Store: ensureClerk
  Store-->>Next: viewer including subscription
```

## Why server actions instead of a marketplace REST API

Forms post to functions in `actions.ts`. Those functions read the session or Clerk user on the server, then call the store. There is no `/api/talent` route. Adding one that trusts an employer id from the body would bypass the gate. New marketplace features should follow the same pattern: identity from Clerk or the signed cookie, then the store.

## Go request lifecycle

1. `cmd/api/main.go` loads `.env` with godotenv, then `config.Load`.
2. pgx opens a pool and pings with a five second timeout. Failure exits the process.
3. If both Clerk JWKS URL and issuer are set, a verifier is constructed. Otherwise JWT checks are off and a warning is logged.
4. If the webhook secret is non-empty, a Svix verifier is constructed. An invalid secret exits the process.
5. `httpapi.NewRouter` mounts Chi middleware and routes.
6. The process listens on `API_PORT` or 8080 until interrupt, then shuts the HTTP server down.

Chi middleware, in order: request id, real IP, recover, security headers, request logger, CORS locked to `WEB_ORIGIN`. Authenticated routes add a 30-request-per-minute limiter and the JWT middleware. The webhook route has its own 60-request-per-minute limiter.

## Errors

Marketplace failures redirect back to the page with `?error=` codes (`phone`, `provider`, `cancelled`, `forbidden`) or return a store code such as `required` or `invalid`. Go handlers use `internal/httpapi/respond` and JSON error bodies. The website does not translate those JSON errors except on the dashboard and counties pages, which have their own copy for an unreachable API.

```mermaid
flowchart TB
  subgraph web [Website]
    page[Server component or action]
    access[canRevealPrivate]
    store[JSON store]
  end
  subgraph go [Go API]
    chi[Chi router]
    jwt[JWT middleware]
    sqlc[sqlc queries]
  end
  page --> access
  page --> store
  page --> chi
  chi --> jwt
  jwt --> sqlc
  sqlc --> neon[(Neon)]
  store --> file[(store.json)]
```
