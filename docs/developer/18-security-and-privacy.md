# Security and privacy

## Secrets

`.env`, `apps/api/.env`, and `apps/web/.env.local` are gitignored. `.env.example` has empty values. Do not paste Neon URLs, Clerk secrets, or Daraja keys into this manual or the public PDF.

The website session HMAC falls back to `hrassistant-dev-session` when `SESSION_SECRET` is unset. Set a long random value before any public deployment that still uses the cookie fallback.

## Identity

Clerk JWT checks use JWKS and issuer. Webhook checks use Svix. Marketplace role comes from Clerk metadata written by our buttons, then is stored server-side. A later request reads the stored role. It does not read a role field from the form.

Admin is only the Postgres role, checked in Go.

## Subscription

Access uses the subscription row and the clock. Pending and failed payments do not create a row. Cancelled rows fail `subscriptionIsActive`. An `active` row past `expiresAt` fails it too. The amount is not taken from the client.

Sandbox confirm requires the payment's user id. A live `providerRef` cannot be sandbox-confirmed.

## Files and search

Resume download is the same function as the profile page. Search omits phone and email. Photos are public by design.

## Go

sqlc parameters, not string-built SQL. CORS is one origin. Authenticated and webhook routes are rate limited. Security headers are applied in `middleware.go`.

## Gaps to treat as open

- The M-Pesa callback does not verify the amount inside the JSON body.
- The JSON store lock is per process only.
- Clerk `unsafeMetadata` can be edited by a user in Clerk's own APIs. A candidate who can set `role` to `employer` on their Clerk user would be stored as an employer on the next `ensureClerk`. They still cannot see contacts until a payment activates a subscription. If that metadata trust is too weak, move the role to a server-only update after a second step. That step is not built.
