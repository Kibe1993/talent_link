# M-Pesa integration

Implemented in `createMpesaStk` and `app/api/payments/mpesa/route.ts`. This is Daraja STK push, not C2B or a standing order.

## When it runs

`providerMode("mpesa")` returns `live` only when consumer key, consumer secret, shortcode, passkey, and `MPESA_CALLBACK_URL` are all set, and `PAYMENTS_MODE` is not `sandbox`. Otherwise checkout stays on the sandbox confirm page and Safaricom is not called.

Default host: `https://sandbox.safaricom.co.ke`, override with `MPESA_API_BASE`.

## Sequence

1. The employer submits the M-Pesa form with a phone number.
2. `normalizeKenyaPhone` accepts `07XXXXXXXX`, `7XXXXXXXX`, or `2547XXXXXXXX`. Anything else redirects to `?error=phone` and does not create a payment.
3. `startPayment` builds a pending payment for `planAmounts[plan]` shillings.
4. In live mode the store calls Daraja inside the same lock:
   - `GET /oauth/v1/generate?grant_type=client_credentials` with HTTP Basic of the consumer key and secret.
   - `POST /mpesa/stkpush/v1/processrequest` with shortcode, base64 password of `shortcode + passkey + timestamp`, `CustomerPayBillOnline`, the server amount, `PartyA` and `PhoneNumber` set to the normalized phone, and `CallBackURL`.
5. `AccountReference` is the first 12 characters of the payment id. `CheckoutRequestID` is stored as `providerRef`. The employer stays on `/checkout/{id}`.
6. Safaricom POSTs the result. The route reads `Body.stkCallback.CheckoutRequestID` and treats `ResultCode === 0` as approved. Any other code is declined. It then `applyProviderResult`.
7. The route always responds `{ ResultCode: 0, ResultDesc: "Accepted" }` so Daraja does not retry a notification the app has already read.
8. `settle` is idempotent for `paid`. `activate` is idempotent on `paymentId`.

## Limits

The callback does not re-check the amount or the phone against the body. It trusts the `CheckoutRequestID` matching a local row. A caller who can hit the callback URL and guess an id could mark that payment paid. Treat the callback as needing a non-public URL and, before production, verify the payload against the stored amount. That verification is not in the current route.

`localhost` is not a usable callback. Set `MPESA_CALLBACK_URL` to a public tunnel when testing live sandbox pushes.

There is no automatic monthly STK. The employer pays again when `expiresAt` passes.
