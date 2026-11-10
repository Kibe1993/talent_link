# Talent search and contact access

Search is `filterProfiles`. It matches the query words against public profile text, then category, field, qualification, and county when those parameters are present. The haystack does not include phone or email. A test asserts that searching the seeded phone finds nobody.

Categories, fields, qualifications, rate labels, and the 47 county names are constants in `catalog.ts`. A profile that fails `fieldBelongs` cannot be saved.

## The gate

```ts
export function canRevealPrivate(viewer: Viewer | null, ownerId: string) {
  if (!viewer) return false;
  if (viewer.id === ownerId) return true;
  return viewer.role === "employer" && viewer.subscribed;
}
```

`viewer.subscribed` is true only when `subscriptionIsActive` found a row for that user. Callers:

- `presentProfile`, used by the profile page
- `app/media/resumes/[id]/route.ts` before reading the file

Both load the viewer with `getViewer`, which uses the Clerk session or the HMAC cookie. Neither accepts `subscribed=true` from the query string.

| Viewer | Other person's phone, email, bio, resume |
| --- | --- |
| Anonymous | Hidden |
| Other candidate | Hidden |
| Employer, no live subscription | Hidden |
| Employer, pending or failed payment | Hidden |
| Employer, cancelled row, or `expiresAt` in the past | Hidden |
| Employer, active and unexpired | Shown |
| The profile owner | Shown |

Photos stay public at `/media/photos/[id]`. That is intentional: the card needs a face. The resume route sets `Cache-Control: private, no-store` and a content disposition attachment.

There is no separate contact endpoint. If you add one, call `canRevealPrivate` with a viewer from `getViewer`. Do not add a parallel check in the component only.
