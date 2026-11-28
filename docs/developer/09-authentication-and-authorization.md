# Authentication and authorization

Authentication answers who the caller is. Authorization answers what that person may do. Clerk authenticates. This codebase authorizes.

## Website identity

When Clerk keys exist, `getViewer` in `queries.ts` calls `auth()` and `currentUser()`. No user id means a visitor. Otherwise `syncClerk` finds a marketplace user by `clerkId`, or by email, or inserts one with no memberships. Clerk `unsafeMetadata` is not read. A new Clerk identity does not become a candidate or an employer until the matching onboarding form is saved.

`/auth/candidate` and `/auth/employer` are the entry points. Each shows Clerk sign-in with sign-up in the same component. After authentication the person returns to `/auth/candidate/continue` or `/auth/employer/continue`. An existing membership opens that dashboard. A missing membership shows the setup form. Saving that form is what creates the membership. The older `/sign-in` and `/get-started` paths redirect there. Opening the other audience's link does not change the memberships by itself.

The active membership is `activeAccount` on the marketplace user. It chooses the dashboard. It does not grant a membership the user does not have. A person can hold both memberships. Switching calls `resolveAccount`, which refuses a missing or inactive membership.

The earlier single-role behavior, which upgraded a candidate to an employer from browser metadata, is gone. Details and diagrams are in [27-account-memberships.md](27-account-memberships.md).

Sign-out is Clerk's `UserButton`. The old cookie session remains only for the fallback forms used when Clerk keys are absent. That cookie is HMAC `hra_session`, secret `SESSION_SECRET` or a dev default. Do not use the dev default in production.

## Go identity

`internal/auth` verifies the bearer JWT against the JWKS URL and issuer. Optional `CLERK_AUTHORIZED_PARTIES` checks `azp`. The middleware loads or creates the Postgres user for that Clerk id. Missing verifier on a protected route fails closed with 503, not an anonymous user.

`POST /v1/webhooks/clerk` checks the Svix signature, then applies the event. The event id is stored in `clerk_webhook_events`. A repeat id does not apply twice.

## Roles

| Actor | How they are recognized | What they may do |
| --- | --- | --- |
| Visitor | No Clerk user and no cookie | Search, public profile, contact form |
| Candidate | Active marketplace membership `candidate` | Candidate dashboard, edit own profile, see own private fields |
| Employer | Active marketplace membership `employer` | Employer dashboard, search, pay, post jobs. Private fields only while `subscribed` |
| Both | Two active memberships, one `activeAccount` | The selected account only. The other dashboard stays closed until `resolveAccount` |
| Admin | Postgres `user_roles.role = admin` | `GET /v1/admin/ping` only. Marketplace activation cannot create this row |

An employer is not an admin. Nothing in the signup UI inserts `admin`. The dashboard copy tells the operator to insert that row in SQL.

Marketplace role and Postgres role are separate. Paying for a package does not write `user_roles`.

```mermaid
sequenceDiagram
  participant Browser
  participant Clerk
  participant Web as Next.js
  participant Store as store.json
  Browser->>Clerk: sign in or sign up
  Clerk-->>Browser: session
  Browser->>Web: continue route for one account type
  Web->>Clerk: currentUser
  Web->>Store: syncClerk, no membership change
  alt membership already active
    Web->>Store: resolveAccount
    Web-->>Browser: that account's dashboard
  else registration was confirmed
    Web->>Store: activateMembership
    Web-->>Browser: that account's dashboard
  else sign-in without that membership
    Web-->>Browser: explanation and an activate button
  end
```
