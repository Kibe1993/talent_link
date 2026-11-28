# Authentication and Permissions

- Clerk authenticates web users when the Clerk environment is configured. The app has a local marketplace session/account path for the existing non-Clerk development experience.
- The Go API validates Clerk RS256 session JWTs against JWKS. Identity is upserted into PostgreSQL; staff/admin roles are read from `user_roles` and cannot be self-assigned through the API.
- The marketplace JSON store separately tracks candidate/employer memberships, active account, and package entitlements. Those memberships do not automatically become Go API roles.
- Candidate profile contact and resume presentation is filtered by `apps/web/lib/marketplace/access.ts`; media routes check profile access server-side. Review these boundaries before adding new disclosure paths.
- `/dashboard` displays Go API identity/roles. Candidate and employer dashboards use the separate marketplace store.
- Admin UI and marketplace admin operations are not implemented. The Go `admin/ping` endpoint is only an authorization probe.
