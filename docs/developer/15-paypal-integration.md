# PayPal integration

Implemented in `createPayPalOrder` and `capturePayPalOrder`. The return page is `app/checkout/paypal/return/page.tsx`.

## When it runs

`providerMode("paypal")` is `live` when `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET` are set and `PAYMENTS_MODE` is not `sandbox`. Default host: `https://api-m.sandbox.paypal.com`.

## Sequence

1. The employer submits the PayPal form. No phone is required.
2. A pending payment is created for the server-side KES amount.
3. Live mode requests `POST /v1/oauth2/token` with `grant_type=client_credentials`.
4. It creates an order at `POST /v2/checkout/orders` with `intent: CAPTURE`. The currency is USD. The value is `max(1, round(amountKes / 129, 2))`. Description is "HR Assistant employer package".
5. `return_url` is `{origin}/checkout/paypal/return`. `cancel_url` is `{origin}/packages?error=cancelled`.
6. The employer is redirected to PayPal's approve link. The order id is `providerRef`.
7. On return, the page reads the `token` query (PayPal's order id) and captures `POST /v2/checkout/orders/{id}/capture`.
8. Body status `COMPLETED` becomes approved. Anything else, including a failed token request, becomes declined.
9. `applyProviderResult` finds the payment by `providerRef`, runs `settle`, and on approval runs `activate`.

Sandbox mode never calls PayPal. The confirm button on the checkout page is rejected when `providerRef` is a real order id.

## What this is not

This is a one-time order, not a PayPal subscription object. Nothing will charge the employer again in 30 days. Renewal is another visit to Packages.

The KES to USD divisor is a fixed 129 in source. It is not a live foreign-exchange quote. Change it in `providers.ts` if the rate should move, and keep the amount check on the server.
