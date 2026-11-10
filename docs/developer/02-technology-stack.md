# Technology stack

Verified from the repository. A library listed here is imported or named in a manifest. Anything not listed is not part of this codebase.

## Website

| Piece | Where it is used |
| --- | --- |
| Next.js 16 App Router | `apps/web`, `next dev` / `next build` |
| React 19 | Pages and components |
| TypeScript | `apps/web` source and `tsc --noEmit` in CI |
| CSS Modules | `*.module.css` next to pages and components |
| Clerk (`@clerk/nextjs`) | `ClerkProvider`, `Show`, `UserButton`, `useClerk`, server `auth` / `currentUser` |
| Vitest | `apps/web` unit tests |
| ESLint | `npm run lint` in `apps/web` |

There is no Redux, React Query, or Tailwind in the marketplace UI. The older desktop folder `hr-assistant` was a different Next app and is not this repository.

## API

| Piece | Where it is used |
| --- | --- |
| Go | `apps/api` |
| Chi | `internal/httpapi/router.go` |
| pgx pool | `cmd/api/main.go` |
| sqlc | `internal/db/sqlc`, regenerate with the root `sqlc` script |
| Goose | `apps/api/migrations` |
| svix | Clerk webhook signature check |
| golang-jwt | Clerk JWT verification |
| godotenv | Loads `.env` from the process working directory |

## Database

PostgreSQL, intended to be Neon. `DATABASE_URL` must be a direct host. A hostname containing `-pooler` is rejected in `internal/config/config.go` because that pooler breaks Goose and pgx prepared statements. Remote URLs must include `sslmode=require`.

## Payments

PayPal Orders API v2 and Safaricom Daraja STK push are implemented in `apps/web/lib/marketplace/providers.ts`. Both default to the provider sandbox hosts. There is no Stripe, no card form, and no automatic recurring charge.

## Not implemented

- Marketplace tables in PostgreSQL
- A job queue or cron that flips subscription rows to expired
- Recurring billing agreements with PayPal or M-Pesa
- A separate staging environment in this repository
