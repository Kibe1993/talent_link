# Account memberships

Clerk proves who the person is. The website store decides which marketplace accounts that person holds. Neon `user_roles` is a separate list used by the Go API for staff and admin. The two stores do not share a transaction, and a marketplace membership never inserts an admin row.

## What changed

The marketplace user used to have one `role`. `ensureClerk` copied `unsafeMetadata.role` and could turn a candidate into an employer when an employer link was opened. That path is removed.

A user now keeps:

- `memberships`: `candidate` and/or `employer`, each `active` or `inactive`, with its own id and `createdAt`.
- `activeAccount`: the membership currently selected, or null.
- `role`: the legacy field. It is updated when a membership is activated or selected. It is not the permission check.
- `accountReview`: true when an old file already had memberships and its legacy `role` named an account that was not among them. No extra membership is created in that case.

`requireCandidate`, `requireEmployer`, and `requireActiveSubscription` in `accounts.ts` read the viewer produced from memberships. Profile saves, job posts, employer-profile saves, and payment starts read the stored user again inside the lock. A browser field, a Clerk metadata value, or a hidden input cannot choose the permission.

## Routes

| Route | Signed out | Signed in with that membership | Signed in without it |
| --- | --- | --- | --- |
| `/sign-in/candidate` | Clerk sign-in, or the password form | Select candidate and open `/candidate/dashboard` | Explain, and offer activation |
| `/sign-in/employer` | Clerk sign-in, or the password form | Select employer and open `/employer/dashboard` | Explain, and offer activation |
| `/get-started/candidate` | Clerk sign-up, or the password form | Open the candidate dashboard | Continue page asks before creating the membership |
| `/get-started/employer` | Clerk sign-up, or the password form | Open the employer dashboard | Continue page asks before creating the membership |

The navbar Accounts menu links to those four routes. On a narrow screen the menu panel sits in the header flow instead of covering the page.

Hire Talent stays public. Get Hired edits a profile only while the active account is candidate. Packages and Post a Job take payment or create a job only while the active account is employer. An employer account can browse with no subscription. Private contact fields still require `requireActiveSubscription`.

## Registration

```mermaid
sequenceDiagram
  participant Browser
  participant Clerk
  participant Web as Next.js
  participant Store as store.json
  Browser->>Web: Join as Candidate
  Web->>Clerk: sign up, return to continue
  Browser->>Web: Activate candidate account
  Web->>Store: publishCandidate after the profile form validates
  Web-->>Browser: /candidate/dashboard
```

Employer registration is the same sequence with `employer`, then `/employer/dashboard`. The employer dashboard collects an organization name, county, and a short note. It also lists subscription status, payment history, and jobs. Saved candidates, job applications, and application status are named on the dashboards as not built.

Signing in does not call `activateMembership`. Choosing the other audience does not remove the membership the person already has.

## Switching

```mermaid
flowchart TD
  request[Switch or open a dashboard] --> member{Active membership exists?}
  member -->|no| explain[Show the missing-account page]
  member -->|yes| select[Set activeAccount]
  select --> dash[Open only that dashboard]
```

The switch control is shown when both memberships are active. It posts `resolveAccount`. Candidate profile edits fail while the employer account is selected. Employer payments fail while the candidate account is selected.

## Existing records

On load, a user with no `memberships` array receives one active membership from the old `role`, and `activeAccount` is set to that role. Profiles, jobs, subscriptions, and payments stay on the same user id. Email is still unique, so the migration does not create a second user.

If `memberships` is already present, the old `role` is not copied in. A disagreement sets `accountReview` and leaves the memberships unchanged.

Rollback of the code, without deleting data, means an older build would ignore `memberships` and trust `role` again. `role` is kept equal to the last account the person selected, so the other membership would not be selected until this build is restored. The JSON is not dropped by the new code. There is no Goose migration because this permission data lives in the website store with the profiles and payments, not in Neon.

## Authorization map

```mermaid
flowchart TD
  clerk[Clerk session] --> sync[syncClerk identity only]
  sync --> memberships[memberships in store.json]
  memberships --> active[activeAccount]
  active --> candidateDash[Candidate dashboard and profile writes]
  active --> employerDash[Employer dashboard, jobs, payments]
  employerDash --> sub{subscribed and unexpired?}
  sub -->|yes| contacts[Private phone, email, background, resume]
  sub -->|no| public[Public profile only]
  neon[Neon user_roles admin] --> api[Go admin ping]
```
