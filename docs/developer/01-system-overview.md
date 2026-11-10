# System overview

HR Assistant is a Kenya talent marketplace. Visitors search public profile cards. A candidate publishes a profile. An employer pays for a time-limited package and, while that package is active, can see phone, email, background, and resume for many candidates. One payment covers the period. It is not a fee per profile.

Two processes do this work. They do not share a transaction.

## Website

`apps/web` is a Next.js application. It renders every marketplace page. It stores profiles, payments, subscriptions, jobs, testimonies, and contact messages in `apps/web/data/store.json`. Uploaded files live under `apps/web/data/uploads`. Both paths are gitignored.

The website also calls PayPal and Safaricom directly from server code in `lib/marketplace/providers.ts`. Those calls do not go through the Go service.

Privacy is decided in `lib/marketplace/access.ts` by `canRevealPrivate`. The profile page and the resume route both use it. The boolean `viewer.subscribed` is computed in the store from subscription status and `expiresAt`. The browser cannot set that boolean.

## Go API

`apps/api` is a Go process. It connects to Neon PostgreSQL with pgx, checks Clerk JWTs, stores API users and roles, records Clerk webhook ids, and serves the 47 counties. It does not store profiles, payments, or resumes.

The Counties page and the Dashboard page are the website screens that call this API. Hire Talent does not.

## Why the split exists

The marketplace was built inside the Next.js app so search, uploads, and payments could ship without waiting for new PostgreSQL tables. The Go service already existed for identity and counties. Putting both in one database would be a migration, not the current design. Do not assume a profile row exists in Postgres. It does not.

```mermaid
flowchart LR
  browser[Browser]
  web[Next.js apps/web]
  json[(store.json and uploads)]
  clerk[Clerk]
  paypal[PayPal]
  mpesa[Safaricom Daraja]
  api[Go apps/api]
  pg[(Neon PostgreSQL)]
  browser --> web
  web --> json
  web --> clerk
  web --> paypal
  web --> mpesa
  web --> api
  api --> clerk
  api --> pg
```
