# Error handling and validation

## Marketplace store codes

`StoreCode` is `forbidden`, `required`, `invalid`, `photo`, `resume`, or `email`. Actions map these to redirects or form state. `email` means the address is already registered. `forbidden` means the role cannot do that action.

`validateProfile` rejects blank required text, over-long fields, a field that is not in the category, an unknown qualification, county, or rate, a non-integer year outside 0 to 60, a bad email, or a phone with fewer than nine digits.

## Payments

`?error=phone` means the M-Pesa number did not normalize. `provider` means the live provider call failed or keys were required and missing inside a live attempt. `cancelled` is the PayPal cancel URL. `plan` is an unknown plan id. Checkout that is not owned by the caller returns a failed sandbox result and does not change the payment.

`settle` ignores a decline after `paid`. `activate` ignores a second call with the same payment id.

## Go

Config errors stop the process before listen: missing `DATABASE_URL`, pooler host, missing `sslmode`, unpaired Clerk settings, bad webhook secret. Handlers return JSON via `respond.Error` with codes such as unauthorized, forbidden, and the webhook's 503 when verification is off.

The counties and dashboard pages catch a failed fetch and show `messages` strings. They do not dump the Go body into the page.

## Logging

Go logs the error string on fatal startup. Do not add the connection string to those lines. The website does not log payment payloads.
