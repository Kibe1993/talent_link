# HRAssistant

HRAssistant is a Kenya-focused talent marketplace. Candidates create structured profiles and pay a listing fee. Employers search that talent database, shortlist people, and reveal contact details through credits or a subscription.

This repository is in **Phase 0: project foundations**. Candidate onboarding, M-Pesa, search, and the admin dashboard are later phases. They are not implemented yet.

## Technology stack

- **Web:** Next.js (App Router), TypeScript, React, CSS Modules, Clerk
- **API:** Go, Chi, pgx, sqlc, Goose
- **Database:** Neon-hosted PostgreSQL. The API only needs a direct Postgres connection string.
- **Auth:** Clerk signs the user in. The Go API checks the Clerk JWT itself.

## Prerequisites

- Node.js 22 or newer
- Go 1.23 or newer
- A Neon project (https://neon.tech). The free plan is enough for Phase 0.
- A Clerk application (email sign-in is enough for Phase 0)

Docker and a local PostgreSQL install are not required. Neon is still ordinary PostgreSQL, hosted for you.

## Installation

From the repository root:

```powershell
npm install
cd apps/api
go mod download
cd ../..
```

In the Neon dashboard, open your project and copy the **direct** connection string. The host looks like `ep-something.region.aws.neon.tech`. Do not copy the string whose host contains `-pooler`. Neon creates the database when you create the project, so there is no local `CREATE DATABASE` step.

Copy the root environment template and fill in real values:

```powershell
Copy-Item .env.example .env
```

Put the Neon string in `DATABASE_URL` inside `.env`. Keep `sslmode=require` on the end. Add your Clerk keys (`CLERK_JWKS_URL`, `CLERK_ISSUER`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`) to the same `.env` file.

Apply migrations from `apps/api`:

```powershell
cd apps/api
go run github.com/pressly/goose/v3/cmd/goose@v3.26.0 -dir migrations postgres "$env:DATABASE_URL" up
```

The migration creates users, roles, webhook receipts, and Kenya's 47 counties.

## Local development

Start both the API and the frontend with a single command from the repository root:

```powershell
npm run dev
```

Or run them individually:

```powershell
npm run dev:api   # Go API on localhost:8080
npm run dev:web   # Next.js on localhost:3000
```

- Website: http://localhost:3000
- API liveness: http://localhost:8080/health
- API readiness (includes the database ping): http://localhost:8080/ready
- Counties: http://localhost:8080/v1/counties

Sign in through the website, open the dashboard, and the page calls `GET /v1/me` with your Clerk session token.

The public sign-in surface exposes two account types: **Candidate** and **Employer**. Administrator accounts are not created through the public UI. To provision an administrator, use the bootstrap CLI — see `docs/RUNBOOK.md` → Administrator provisioning:

```powershell
cd apps/api
go run ./cmd/admin bootstrap --clerk-user-id=user_xxx --email=admin@example.com
```

Verify with `go run ./cmd/admin list`. Once the initial admin exists, additional admins can be created through `POST /v1/admin/admins` by an authenticated admin.

## Testing

```powershell
cd apps/api
go test ./...
npm run test --prefix apps/web
npm run lint --prefix apps/web
```

`go test` includes a JWT test that signs a token with a local key and checks that the API verifier accepts a good token and rejects a bad issuer or an expired token. It does not call Clerk.

## What Phase 0 includes

- Monorepo layout
- Next.js app with English UI copy kept in `apps/web/messages/en.json`
- Go API with configuration, structured logs, request IDs, and consistent error responses
- PostgreSQL migrations and county reference data
- Clerk sign-in on the website and JWT verification in Go
- `GET /v1/me` for the signed-in user (returns server-verified roles from `user_roles`)
- `GET /v1/admin/ping` which only succeeds for an `admin` role stored in PostgreSQL
- `POST /v1/admin/admins` for authorized admin provisioning (gated by `requireAdmin`)
- `cmd/admin` CLI with `bootstrap` and `list` subcommands for admin provisioning and inspection
- Clerk webhook receiver that verifies Svix signatures

## What is not built yet

Candidate profiles, listing fees, M-Pesa, employer search, videos, verification, Kiswahili, and the admin dashboard. Do not treat buttons or pages for those areas as available. They are not in the app yet.

## Deployment

Production deployment is documented as a later operations task in `docs/RUNBOOK.md`. Do not deploy this Phase 0 tree as a finished marketplace.
