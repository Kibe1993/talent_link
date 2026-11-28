# Employer registration and hiring pipeline

The current path is `/auth/employer`, then Clerk sign-in or sign-up, then `/auth/employer/continue`. An existing employer membership opens the dashboard. A new one fills the company form. Saving the company creates the employer membership and does not start a subscription. Opening Packages or Post a Job does not convert a candidate. A subscription is still required only for private contact details.

```mermaid
sequenceDiagram
  participant Employer
  participant Clerk
  participant Web as Next.js
  participant Provider as PayPal or M-Pesa
  Employer->>Clerk: sign up from Packages or Post a Job
  Web->>Web: ensureClerk role employer
  Employer->>Web: search /hire and open /talent/id
  Web-->>Employer: public card, private fields locked
  Employer->>Web: Pay on /packages
  Web->>Web: payment pending, no subscription
  Web->>Provider: live checkout only when keys exist
  Provider-->>Web: approved callback or return
  Web->>Web: payment paid, one active subscription
  Employer->>Web: open the same profile
  Web-->>Employer: phone, email, background, resume
```

1. Packages and Post a Job use `AuthLink` with `role="employer"`.
2. Clerk signup stores that metadata. `ensureClerk` writes role `employer`, upgrading a previous candidate.
3. `/hire` does not check role. Filters are query parameters parsed by `lib/marketplace/params.ts` and applied in `filterProfiles`.
4. `/talent/[id]` loads the profile and `presentProfile`. `subscribed` is false until a live subscription exists, so the locked panel renders. The resume route would return 403 if called anyway.
5. The employer chooses monthly or annual. The server action `beginPayment` calls `startPayment`. Non-employers get `forbidden`.
6. A `pending` payment is stored. `toViewer` does not look at payments. Access stays off.
7. Sandbox: the owner confirms on `/checkout/[id]`. Live PayPal: capture on the return URL. Live M-Pesa: the callback. All three call `settle` then `activate`.
8. `activate` inserts one subscription with `expiresAt` 30 or 365 days out, cancelling any previous live row so only one grants access. History stays in the array.
9. The next profile render sets `subscribed` true. `canRevealPrivate` allows this employer. Other employers are unchanged.
10. `/jobs/new` checks `viewer.role === "employer"` in the page and again in the action. A package is not required to post a job. That is the current rule.

After `expiresAt`, `subscriptionIsActive` is false without a cron job. The employer pays again from Packages. The new period is added on top of any remaining time.
