# Environment configuration

The process that needs a variable is the one that must see it. There is not a single shared runtime file.

| Variable | Process | File to use locally |
| --- | --- | --- |
| `API_PORT`, `DATABASE_URL`, `WEB_ORIGIN` | Go | `apps/api/.env` |
| `CLERK_JWKS_URL`, `CLERK_ISSUER`, `CLERK_AUTHORIZED_PARTIES`, `CLERK_WEBHOOK_SECRET` | Go | `apps/api/.env` |
| `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Next.js | `apps/web/.env.local` |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | Next.js | `apps/web/.env.local` |
| `APP_URL` | Next.js payment redirects | `apps/web/.env.local` |
| `PAYPAL_*`, `MPESA_*`, `PAYMENTS_MODE` | Next.js | `apps/web/.env.local` |
| `SESSION_SECRET` | Next.js cookie fallback | `apps/web/.env.local` |

`clerkConfigured` is true only when both the publishable key and `CLERK_SECRET_KEY` are set. One key leaves the local email forms in place.

`PAYMENTS_MODE=sandbox` forces sandbox even when provider keys exist.

Go refuses to start if `DATABASE_URL` is empty, if the host contains `-pooler`, or if a remote URL lacks `sslmode=require`, `verify-ca`, or `verify-full`. Clerk URL and issuer must both be set or both be empty.

Do not copy secret values into docs, issues, or the client PDF. `.env.example` at the repository root is the name list.

A root `.env` may exist on a developer machine because it was created by hand. The Go command documented above does not load it unless you start the process from the root, which you should not do: `go.mod` is in `apps/api`. The consistent approach is the two files in the table.
