# Payment and Entitlement Flow

## Implemented flow

1. An employer selects an existing monthly or annual plan on `/packages`.
2. The marketplace store creates a pending JSON payment record. Prices and access durations are configured by `EMPLOYER_*` environment settings with the repository's current defaults documented in `.env.example`.
3. PayPal creates an order and is captured by the server return route, or M-Pesa starts an STK push and later receives the callback route.
4. A successful settlement creates a JSON subscription with a start and expiry date. Profile access checks active subscription dates.

## Environment behavior and limits

- Development can use an explicit sandbox confirmation flow.
- Production now fails closed unless provider credentials and production API endpoints are configured. Sandbox confirmation is blocked in production. For PayPal, the code accepts the official live base URL only; PayPal documents separate sandbox and production endpoints in [its REST API request guide](https://developer.paypal.com/api/make-api-requests/).
- Payments, subscriptions, and entitlement checks are in the JSON store, not PostgreSQL. There is no package management UI, transaction reconciliation screen, receipt system, or migration to durable shared storage.
- M-Pesa callback authentication/reconciliation needs a dedicated security review before treating this as production-ready. Do not represent current package checkout as a complete production payment system.
- Package values are configurable per deployment through trusted server environment settings. An administrator package-management UI and database-backed package records are still absent.
