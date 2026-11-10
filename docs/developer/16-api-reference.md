# API reference

These are the Go routes in `NewRouter`. The website does not expose a public REST API for profiles. Marketplace mutations are server actions.

Base URL in development: `http://localhost:8080`.

## GET /health and GET /v1/health

No authentication. Response `{"status":"ok"}` when the process is listening. Does not ping the database.

## GET /ready

No authentication. Runs `SELECT 1` through the pool. 200 when Postgres answers. 503 when it does not.

## GET /v1/counties

No authentication. Returns the county rows from sqlc: code and name. Used by the Counties page.

## GET /v1/me

Requires `Authorization: Bearer` with a Clerk JWT when the verifier is configured. 401 when the token is missing or invalid. 503 when the verifier was not configured but the route still demands it. Response is the Postgres user: id, clerk user id, email, status, and roles. The website dashboard calls this with the session token.

## GET /v1/admin/ping

Same authentication, then `requireAdmin`. 403 when the user has no `admin` role. 200 `{"ok":true}` when they do. The browser cannot add the role.

## POST /v1/webhooks/clerk

No Clerk user session. Requires Svix headers `svix-id`, `svix-timestamp`, and `svix-signature`. 401 when the signature fails. 503 when the verifier was not constructed. 200 when the event is stored. A duplicate `svix-id` is acknowledged and not applied again.

Rate limits: 30 authenticated requests per minute per limiter key, 60 webhook requests per minute. CORS allows the single `WEB_ORIGIN`, methods GET, POST, and OPTIONS.

## Missing on purpose

There is no Go route for profiles, checkout, or resumes. Adding those without moving the JSON store would create a second source of truth. Track that as future work in `25-future-development.md`, not as a hidden endpoint.
