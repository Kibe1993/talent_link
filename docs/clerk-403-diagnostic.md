# Clerk 403 Diagnostic Checklist

> **Trigger:** Execute this checklist only when the CSP is verified correct (no browser-console violations) but `POST https://*.clerk.accounts.dev/v1/client/sign_ups` still returns HTTP 403.

When the Content-Security-Policy is correct and Clerk's `bootstrap.js` loads successfully, a persistent `403` on the Clerk sign-up/sign-in API indicates a Clerk-side configuration or account-state issue, not an application-code issue. Work through the steps in order.

## 1. Allowed origins

Clerk rejects requests whose origin is not allowlisted for the instance.

1. Open the Clerk dashboard: <https://dashboard.clerk.com>
2. Select the instance used by this app (dev: `funky-lamprey-3889`; prod: the live instance).
3. Navigate to **Settings → Domains & URLs → Allowed origins** (or **Restrictions → Allowed origins** in newer dashboard layouts).
4. Ensure the following origins are listed:
   - Development: `http://localhost:3000`
   - Production: the deployed site origin (e.g. `https://talent-link.example.com`)
5. If missing, add the origin and save. Restart the dev server and retry sign-in.

## 2. Dev instance usage limits

Development instances (`pk_test_` / `sk_test_`) have strict usage limits. Hitting them can cause requests to be rejected.

1. In the Clerk dashboard, check the instance's usage/billing screen for any "limit reached" or "rate limited" indicator.
2. If the limit has been hit, either wait for the limit window to reset, upgrade to a paid plan, or create a fresh development instance and update `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` in `.env.local`.
3. The browser console warning "Clerk has been loaded with development keys. Development instances have strict usage limits" is informational — it does not by itself indicate a 403, but confirms the dev-instance path is in use.

## 3. Instance status

A paused or deleted instance rejects all API calls with 403.

1. In the Clerk dashboard, confirm the instance status is **Active**.
2. If the instance is **Paused**, resume it.
3. If the instance has been **Deleted**, create a new instance, update the keys in `.env.local`, and re-allowlist origins (step 1).

## 4. Escalation

If all three checks above pass and the 403 persists:

1. Capture the full request and response headers for the failing `POST .../v1/client/sign_ups` call from the browser Network tab.
2. Note the Clerk support reference code from the error page (e.g. `aHeubK3D`).
3. Contact Clerk support (<https://clerk.com/support>) with the reference code, the failing request HAR, and the instance ID.
4. Alternatively, inspect the instance's request logs in the Clerk dashboard under **Logs → Requests** for a server-side rejection reason.