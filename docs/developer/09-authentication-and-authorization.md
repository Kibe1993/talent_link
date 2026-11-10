# Authentication and authorization

Authentication answers who the caller is. Authorization answers what that person may do. Clerk authenticates. This codebase authorizes.

## Website identity

When Clerk keys exist, `getViewer` in `queries.ts` calls `auth()` and `currentUser()`. No user id means a visitor. Otherwise `ensureClerk` finds a marketplace user by `clerkId`, or by email, or inserts one. The role comes from Clerk `unsafeMetadata.role`. The value `employer` is stored only when signup was started with that metadata (`AuthLink` and `OpenClerkModal` pass it from Packages and Post a Job). Every other signup is `candidate`. A later employer signup upgrades a candidate. It does not downgrade an employer.

Sign-out is Clerk's `UserButton`. The old cookie session remains only for the fallback forms used when Clerk keys are absent. That cookie is HMAC `hra_session`, secret `SESSION_SECRET` or a dev default. Do not use the dev default in production.

## Go identity

`internal/auth` verifies the bearer JWT against the JWKS URL and issuer. Optional `CLERK_AUTHORIZED_PARTIES` checks `azp`. The middleware loads or creates the Postgres user for that Clerk id. Missing verifier on a protected route fails closed with 503, not an anonymous user.

`POST /v1/webhooks/clerk` checks the Svix signature, then applies the event. The event id is stored in `clerk_webhook_events`. A repeat id does not apply twice.

## Roles

| Actor | How they are recognized | What they may do |
| --- | --- | --- |
| Visitor | No Clerk user and no cookie | Search, public profile, contact form |
| Candidate | Marketplace role `candidate` | Edit own profile, see own private fields, write a testimony |
| Employer | Marketplace role `employer` | Search, pay, post jobs. Private fields only while `subscribed` |
| Admin | Postgres `user_roles.role = admin` | `GET /v1/admin/ping` only |

An employer is not an admin. Nothing in the signup UI inserts `admin`. The dashboard copy tells the operator to insert that row in SQL.

Marketplace role and Postgres role are separate. Paying for a package does not write `user_roles`.

```mermaid
sequenceDiagram
  participant Browser
  participant Clerk
  participant Web as Next.js
  participant Store as store.json
  Browser->>Clerk: openSignUp with role metadata
  Clerk-->>Browser: session
  Browser->>Web: next request
  Web->>Clerk: currentUser
  Web->>Store: ensureClerk
  Note over Store: role candidate or employer
```
