# HRAssistant

HRAssistant is a Kenya-focused talent marketplace. Candidates create structured profiles and pay a listing fee. Employers search that talent database, shortlist people, and reveal contact details through credits or a subscription.

## Technology stack

- **App:** Next.js (App Router), TypeScript, React, CSS Modules, Clerk
- **Database:** Neon-hosted PostgreSQL via `node-pg-migrate` migrations
- **Auth:** Clerk signs the user in; server-side Route Handlers verify the session
- **Payments:** M-Pesa (Safaricom Daraja) and PayPal sandbox
- **Rate limiting:** Upstash Redis (in-memory fallback for dev)

## Prerequisites

- Node.js 22 or newer
- A Neon project (https://neon.tech)
- A Clerk application (email sign-in)

## Installation

From the repository root:

```bash
npm install
```

In the Neon dashboard, copy the **direct** connection string (host looks like `ep-something.region.aws.neon.tech`, not `-pooler`). Copy the environment template and fill in real values:

```bash
cp .env.example .env
```

Put the Neon string in `DATABASE_URL` inside `.env`. Add your Clerk keys (`CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_WEBHOOK_SECRET`). Set `MPESA_WEBHOOK_SECRET` to a strong bearer token for M-Pesa callback verification.

Apply migrations:

```bash
npm run migrate
```

## Local development

```bash
npm run dev
```

- Website: http://localhost:3000
- API health: http://localhost:3000/api/health
- Counties: http://localhost:3000/api/v1/counties

Sign in through the website, open the dashboard, and the page calls `GET /api/v1/me` with your Clerk session token.

The public sign-in surface exposes two account types: **Candidate** and **Employer**.%20Administrator%20access%20is%20gated%20by%20the%20%60admin%60%20role%20in%20the%20%60user_roles%60%20table%20or%20Clerk%20%60publicMetadata.adminRole%20=%20%22admin%22.

## Testing

```bash
npm run test --prefix apps/web
npm run lint --prefix apps/web
```

The test suite includes contract tests (154 tests) covering API route handlers and DFX tests for rate limiting, CORS, security headers, Neon host validation, and parameterized queries.

## Project structure

```
apps/web/          Next.js application (App Router)
  app/             Pages and API Route Handlers (/api/v1/...)
  lib/             Server and client libraries
    server/        DB, auth, services, rate limiting, errors
    marketplace/   Store, queries, actions, payments
  tests/           Contract and DFX tests
  e2e/             Playwright E2E tests
docs/              Project documentation
scripts/           Migration runner
```

## Deployment

Production deployment is on Vercel (single-service, Next.js only). Production URL: https://talentlink-six.vercel.app

See `docs/ENVIRONMENT_VARIABLES.md` for the full environment variable reference.
