# Deployment and production

This repository has CI tests. It does not have a hosting manifest, a Dockerfile, or a production workflow. Treat deployment as unfinished.

## Before a public host

- Set `SESSION_SECRET` if the cookie fallback can still run.
- Put Clerk keys in the website environment and JWKS, issuer, and a real `whsec_` webhook secret in the API environment.
- Use the direct Neon URL with `sslmode=require`.
- Point `WEB_ORIGIN` and `APP_URL` at the public website origin.
- Put the website `data` directory on persistent disk, or accept that every deploy reseeds an empty store.
- Give M-Pesa a public `MPESA_CALLBACK_URL`.
- Switch `PAYPAL_API_BASE` and `MPESA_API_BASE` off the sandbox hosts only when you intend to charge.
- Do not set `PAYMENTS_MODE=sandbox` in production.

## Environments

| Name | What exists now |
| --- | --- |
| Local | Your machine, localhost ports 3000 and 8080 |
| Sandbox | PayPal sandbox host and Safaricom sandbox host, selected by the default bases |
| Staging | Not configured |
| Production | Not configured |

Sandbox and the in-app sandbox confirm are different. The in-app confirm runs when keys are missing and charges nothing. Provider sandbox still creates provider-side test transactions.

## Release checklist

- `npm run pipeline` is green.
- Visitor, other candidate, and unpaid employer get no phone and a 403 resume.
- Pending payment does not unlock a profile.
- A second payment leaves a single granting subscription and a later `expiresAt`.
- PayPal cancel does not activate.
- M-Pesa result code other than 0 does not activate.
- Repeating the same callback does not insert another subscription.
- Admin ping returns 403 for a normal employer.
