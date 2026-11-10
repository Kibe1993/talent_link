# Decisions

## D1. Separate repository from other desktop projects

**Problem:** The HRAssistant brief was opened while another product, ai-drama-studio, was the active workspace.

**Selected solution:** Create `C:\Users\kiber\Desktop\HRAssistant` as its own Git repository.

**Alternatives considered:** Building inside ai-drama-studio.

**Why:** The products do not share users, data, or a release cycle. Mixing them would put recruitment data next to an unrelated application.

**Consequences:** This repository starts empty of product features and follows the HRAssistant phase plan.

## D2. Neon for the development database

**Problem:** The API needs PostgreSQL. A local Windows install requires a password and a running service. The product owner chose Neon instead.

**Selected solution:** Put a Neon direct connection string in `DATABASE_URL`. The Go code stays normal PostgreSQL through pgx. Remote URLs must use `sslmode=require`. Hosts containing `-pooler` are rejected.

**Alternatives considered:** Local PostgreSQL 18, Docker, or Neon's pooled connection for the API and migrations.

**Why:** Neon is managed PostgreSQL, so the schema, Goose, and sqlc do not change. The pooled host is PgBouncer in transaction mode. Goose advisory locks and pgx prepared statements fail on it. One direct connection is enough for this single API process.

**Consequences:** The machine needs internet access to reach Neon. The connection string is a secret and stays in `apps/api/.env`. A later deployment with many API instances can revisit pooling.

## D3. Go module path `hrassistant/api`

**Problem:** The API needs a module path before any code is pushed to a remote host.

**Selected solution:** `hrassistant/api`.

**Alternatives considered:** A guessed GitHub URL.

**Why:** The remote organization is not decided. A local module path is valid and can be changed before the first public module release.

**Consequences:** Imports look like `hrassistant/api/internal/config`.

## D4. Schema snapshot for sqlc

**Problem:** Goose down migrations are SQL that sqlc would also try to parse, which produces conflicting tables.

**Selected solution:** Goose files in `migrations/` are what we apply. `sqlc/schema.sql` is the current-state snapshot sqlc reads.

**Alternatives considered:** Up-only migration files with no down section.

**Why:** We keep reversible migrations and typed queries.

**Consequences:** A new migration must update `sqlc/schema.sql`, then sqlc must be regenerated.

## D5. Roles live in PostgreSQL, not in the browser

**Problem:** The product has candidate, employer, staff, and admin roles. Clerk can also store metadata, and a client could send a role in a request body.

**Selected solution:** `user_roles` is the only authorization source. Phase 0 has no endpoint that inserts `staff` or `admin`. A new authenticated user gets a row in `users` and no roles.

**Alternatives considered:** Default every new person to `candidate`, or copy a role from a Clerk public metadata field.

**Why:** A person may be an employer. Staff and admin must be assigned by an authorized operator. Defaulting everyone to candidate would be a product decision about account types that belongs to Phase 1.

**Consequences:** The dashboard can show an empty role list. Admin ping returns 403 until a role is inserted with SQL. Phase 1 will add an explicit "join as candidate or employer" action.

## D6. Verify Clerk JWTs in Go with JWKS

**Problem:** The API must not trust a user id sent by the website unless the token is Clerk's.

**Selected solution:** The API verifies RS256 session tokens against `CLERK_JWKS_URL` and `CLERK_ISSUER`. The Clerk secret key stays in the Next.js app.

**Alternatives considered:** Sharing `CLERK_SECRET_KEY` with the API, or accepting a user id header.

**Why:** Public-key verification matches Clerk's session tokens. Keeping the secret key out of the API reduces the impact of an API configuration leak.

**Consequences:** Protected routes stay unavailable until `CLERK_JWKS_URL` and `CLERK_ISSUER` are set. They fail with `auth_not_configured` rather than a successful fake user.

## D7. Webhook signature and receipt

**Problem:** Clerk webhooks update local users. An unsigned or replayed request must not change accounts.

**Selected solution:** Verify Svix signatures. Store the Svix id in `clerk_webhook_events`. Duplicate ids are acknowledged and ignored.

**Alternatives considered:** Updating users only when `/v1/me` is called.

**Why:** The spec requires webhook synchronization and duplicate protection. `/v1/me` still upserts the Clerk id so a developer can try the protected route before the webhook is pointed at localhost.

**Consequences:** `CLERK_WEBHOOK_SECRET` is required for the webhook route. Email may be blank until Clerk delivers `user.created` or `user.updated`.

## D8. Soft-delete on Clerk user.deleted

**Problem:** A hard delete now would become painful once payments and profiles reference `users`.

**Selected solution:** `user.deleted` sets `users.status` to `deleted`. Later requests for that account receive `403` with code `account_inactive`.

**Alternatives considered:** `DELETE FROM users`.

**Why:** Phase 0 has no retention workflow yet. Marking the account inactive is reversible by an operator if Clerk sends the event by mistake. A future deletion phase can remove personal data under the retention rules.

**Consequences:** Rows remain. This is not the candidate data-deletion feature.

## D9. English copy in message files

**Problem:** The product will support English and Kiswahili. Hardcoded sentences are difficult to translate later.

**Selected solution:** User-facing website copy lives in `apps/web/messages/en.json`.

**Alternatives considered:** A full translation framework in Phase 0.

**Why:** Separating strings is the requirement. Kiswahili and locale routing are Phase 4.

**Consequences:** Phase 0 has no language switcher.

## D10. In-memory rate limit

**Problem:** Sensitive routes need a limit. Redis is not justified yet.

**Selected solution:** A process-local sliding window on authentication and webhook routes.

**Alternatives considered:** Redis, or no limit until production.

**Why:** One local API process is the Phase 0 deployment. The limiter still teaches the middleware boundary.

**Consequences:** Restarting the API clears counters. Multiple machines would each count separately.

## D11. Email stored as text in Phase 0

**Problem:** `citext` is the usual way to store emails case-insensitively. sqlc's offline parser does not understand `citext` unless it is connected to a live database. This machine's PostgreSQL asks for a password, so generation cannot depend on that connection.

**Selected solution:** `users.email` is `text`. The identity key is `clerk_user_id`.

**Alternatives considered:** Enable `citext` now and point sqlc at `DATABASE_URL`.

**Why:** Typed queries must generate on a machine that has not been given the database password yet.

**Consequences:** Case-insensitive uniqueness of email is not enforced yet. Add `citext` or a functional unique index when employer and candidate contact details land.

## D12. Next.js caching and Clerk session check

**Problem:** The Next.js scaffold enabled component caching. Clerk's helper is still a middleware function, while Next.js 16 prefers a `proxy.ts` file.

**Selected solution:** Leave component caching off. Use Next.js 16 `apps/web/proxy.ts`. Inside it, call Clerk's `clerkMiddleware` only when both Clerk keys exist.

**Alternatives considered:** Leave the deprecated `middleware.ts` file, or turn caching on immediately.

**Why:** Next.js 16 warns that `middleware.ts` is deprecated. The dashboard response depends on the signed-in person, so it must not be cached. The website still starts when Clerk keys are empty, and protected API calls fail closed in Go.

**Consequences:** `proxy.ts` runs on the Node.js runtime. That is acceptable for checking a session cookie.
