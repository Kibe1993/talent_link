# Subscription and payment architecture

One employer payment buys a period of access to private fields on every profile, not a fee per candidate.

| Plan | Price | Length |
| --- | --- | --- |
| Free | KES 0 | No private access |
| Monthly | KES 4,999 | 30 days |
| Annual | KES 39,999 | 365 days |

Prices are `planAmounts` in `lib/marketplace/payments.ts`. Length is `subscriptionExpiry`. The amount stored on the payment is taken from `planAmounts` on the server. The browser does not send the price.

## Two records

`Payment` tracks money:

| Status | Meaning |
| --- | --- |
| `pending` | Checkout started. No access. |
| `paid` | Provider or sandbox confirmed. `settle` will not move a paid row back to failed. |
| `failed` | Declined. No subscription is created. |

`Subscription` tracks entitlement. A row is inserted only inside `activate`, which runs after the payment is paid.

| Status | Meaning |
| --- | --- |
| `active` | May grant access if `expiresAt` is still in the future |
| `cancelled` | Replaced by a newer purchase, or otherwise ended early. Does not grant access |
| `expired` | Reserved for a row whose period has ended. Access does not depend on this label alone |

`subscriptionIsActive` returns true only when status is `active` and `expiresAt` is strictly after now. A pending payment has no subscription row, so it cannot pass this check. There is no background job. The check is the expiry.

```mermaid
stateDiagram-v2
  [*] --> pending: employer starts PayPal or M-Pesa
  pending --> failed: provider declines
  pending --> paid: provider approves or sandbox confirm
  paid --> activeSub: activate inserts one subscription
  activeSub --> cancelled: a later payment supersedes it
  activeSub --> noAccess: now passes expiresAt
```

## One active row, history kept

`activate` returns immediately if a subscription already has this `paymentId`. A repeated callback does not insert a second row.

If the employer already has a live subscription, that row is marked `cancelled` with `cancelledAt`, and a new active row is inserted. The new `expiresAt` is one period after the later of "now" and the previous `expiresAt`, so leftover days are kept and two active rows are not left behind. Older rows remain in the array.

Renewal is manual. The employer opens Packages and pays again. PayPal Billing Subscriptions and M-Pesa standing orders are not implemented. Do not document this as auto-renew.

## Who may start a payment

`startPayment` rejects any user whose role is not `employer`. Amount, currency, and plan come from the server. Sandbox completion checks that the caller is the user on the payment, and it refuses a `providerRef` that does not start with `sandbox-`.

## Access

`toViewer` sets `subscribed` from `subscriptionIsActive` and copies `expiresAt` onto the viewer. `canRevealPrivate` then requires `role === "employer" && subscribed`, or ownership. The account page shows the plan and the expiry date when access is on.

Seeded member `user-member` has an annual row with `expiresAt` in 2099 so local demos stay subscribed. That row uses provider `seed` and is not a real charge.
