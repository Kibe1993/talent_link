# Candidate registration pipeline

The current path is `/auth/candidate`, then Clerk sign-in or sign-up, then `/auth/candidate/continue`. An existing candidate membership opens the dashboard. A new one fills the profile form. Membership is created only when that form validates. Chapter 28 describes the fields. `syncClerk` does not assign the membership.

```mermaid
sequenceDiagram
  participant Visitor
  participant Clerk
  participant Web as Next.js
  participant Store as store.json
  Visitor->>Web: Join as Candidate
  Web->>Clerk: openSignUp role candidate
  Clerk-->>Web: user id, email, metadata
  Web->>Store: ensureClerk
  Visitor->>Web: POST profile on Get Hired
  Web->>Web: validateProfile and inspectUpload
  Web->>Store: save profile and files
  Note over Store: searchable on the next Hire Talent read
```

1. The visitor opens `/` or `/get-hired`.
2. Join as Candidate, Get Started, or the Get Hired prompt calls `ClerkModalButton` or `OpenClerkModal` with role `candidate`.
3. Clerk collects the account. This app does not collect the password itself when Clerk is on.
4. The next server render runs `getViewer`. `unsafeMetadata.role` is not `employer`, so the role is `candidate`.
5. `ensureClerk` writes `clerkId`, email, name, and role. Duplicate email attaches the Clerk id to the existing row instead of inserting a second user.
6. `/get-hired` renders `ProfileForm` only when `viewer.role === "candidate"`.
7. The action checks the same role again, then `validateProfile`.
8. Photo and resume pass `inspectUpload` or the save is rejected.
9. `saveProfile` updates the existing profile for that user id or inserts one, then the files are written under `data/uploads`.
10. `search` includes the profile. Phone and email are not in the search text (`lib/marketplace/search.ts`).

Public fields on the card: name, headline, category, field, qualification, county, years, rate, skills, photo. Private: bio, phone, email, resume. The owner passes `canRevealPrivate` because `viewer.id === profile.userId`.

Incomplete forms return `required` or `invalid`. A bad file returns `photo` or `resume`. Another candidate opening this profile does not see private fields, even if some other flag on the viewer says subscribed. Tests cover that case.

There is no draft state. A failed save leaves the previous profile unchanged because the store writes the file only after validation succeeds inside the lock.
