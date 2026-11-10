# Testing and quality assurance

## Commands

From the repository root:

- `npm run test:web` runs Vitest in `apps/web`.
- `npm run test:api` runs `go test ./...` in `apps/api`.
- `npm run pipeline` runs both, in that order.
- `npm exec --prefix apps/web -- tsc --noEmit` is what CI uses for types.

CI is `.github/workflows/pipeline.yml`. The web job installs `apps/web`, tests, and typechecks. The API job uses the Go version in `apps/api/go.mod`.

## What the website tests lock in

`marketplace.test.ts`

- Search does not match a phone number.
- `canRevealPrivate` allows the owner and a subscribed employer, and refuses a visitor, another candidate, and an employer who is not subscribed.
- `presentProfile` strips email for an unsubscribed employer.
- Session tokens expire and reject tampering.
- Upload magic bytes.
- The store keeps a resume hidden until sandbox payment completes, refuses a second employer completing that payment, and extends `subscriptionExpiresAt` on a second successful payment instead of granting access before payment.

`payments.test.ts`

- Phone normalization and the two prices.
- Decline, approve, and paid-is-sticky.
- 30-day and 365-day expiry, and rejection of cancelled, expired, null-dated, and past-due rows.

`api.test.ts` checks the client helper against a stubbed response, not a live Neon database.

Go packages test config rules, the router, the limiter, county seed data, the user service, JWT verification, and Svix.

## Not covered by automation

A real Daraja callback, a real PayPal capture, and a Clerk browser modal. Those need sandbox keys and a manual pass. The checklist is in `23-deployment-and-production.md`.
