# Implementation report

This pass inspected the repository and documented the running design. It also changed subscription entitlement so a paid package has an end date.

## Already working before this pass

- Next.js marketplace: search, profiles, uploads, jobs, contact, testimonies.
- Clerk modal for Sign In and Get Started, with role metadata for candidate and employer.
- `canRevealPrivate` on the profile view and the resume route.
- PayPal order plus capture, and M-Pesa STK plus callback, both behind a sandbox fallback.
- Go API for health, readiness, counties, `/v1/me`, admin ping, and Clerk webhooks.
- Neon-oriented config checks and Goose migrations for identity and counties.
- CI pipeline for web tests, web typecheck, and Go tests.
- A public PDF linked from the footer. The previous PDF mixed operator detail into the client download.

## Changed in this pass

- Subscriptions now have `id`, `expiresAt`, and `cancelledAt`, and status `active`, `expired`, or `cancelled`.
- Access requires `active` and a future `expiresAt`. Pending and failed payments still create no subscription.
- A repeated payment id does not create a second row. A new payment cancels the previous live row and starts a new period from the later of now and the old expiry, so history remains and leftover days are kept.
- The account page shows the expiry date while access is on.
- Tests cover unpaid employers, other candidates, expiry math, and a second sandbox payment.
- This developer manual was added under `docs/developer` and is not linked from the site.
- The footer PDF is a client guide only. It does not describe source layout, schemas, or secrets.

## Account memberships

Clerk still authenticates. The website store now keeps candidate and employer memberships separately. Sign-in selects one that already exists. Registration activates one only after the continue form is submitted. A candidate is not turned into an employer by opening an employer link. Admin remains a Neon `user_roles` row and is not granted here. The public footer guide was not changed.

## Still incomplete

- Marketplace data is still JSON, not PostgreSQL. The two user ids are not the same.
- No automatic renewal with either provider.
- No cron. Expiry is evaluated on read.
- M-Pesa callback does not check the amount in the payload.
- Clerk role metadata can be changed outside our UI. Payment is still required for contact access.
- No production deploy, staging environment, or object storage.
- Go tests do not hit a live Neon database.

## How to confirm

From the repository root, `npm run test:web`. The payment tests expect a monthly period of 30 days and an annual period of 365 days, and they expect cancelled and past-due rows to grant nothing.
