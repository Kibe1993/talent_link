# Authentication and Permissions

- Clerk authenticates web users when the Clerk environment is configured. The app has a local marketplace session/account path for the existing non-Clerk development experience.
- The Go API validates Clerk RS256 session JWTs against JWKS. Identity is upserted into PostgreSQL; staff/admin roles are read from `user_roles` and cannot be self-assigned through the API.
- The marketplace JSON store separately tracks candidate/employer memberships, active account, and package entitlements. Those memberships do not automatically become Go API roles.

## Public account types

The public sign-in and registration surfaces expose exactly two account types: **Candidate** and **Employer**. There is no admin option on the sign-in page, the account-selection panel, or any self-service registration flow. Administrator accounts are never created through the public UI.

## Administrator access

Administrator access is gated by a server-verified `admin` role in the `user_roles` PostgreSQL table. The role is read by the Go API after JWT verification — never from client-readable Clerk `publicMetadata`.

### Frontend role derivation

The frontend `getViewer` function derives `isAdmin` from the `GET /v1/me` response `roles` array, which is populated server-side from `user_roles`. If the API call fails, `isAdmin` defaults to `false` (fail-closed). The `publicMetadata` field on Clerk users is not consulted for access decisions.

### Admin page access

The `/admin` page performs a server-side `GET /v1/admin/ping` check. The `requireAdmin` middleware on the Go API reads the principal's roles from the request context (populated by `authenticate` from `user_roles`) and emits audit log events:

- `auth.admin.access.granted` — caller has the admin role
- `auth.admin.access.denied` — caller lacks the role or no principal (`reason=missing_role` or `reason=no_principal`)

### Admin provisioning

Administrators are provisioned through two controlled paths:

1. **Bootstrap CLI** — `go run ./cmd/admin bootstrap --clerk-user-id=<id> [--email=<email>]` from `apps/api`. This is an explicitly invoked operator process that never runs as a side effect of API startup. See `docs/RUNBOOK.md` for the full procedure.

2. **Provisioning endpoint** — `POST /v1/admin/admins` with a JSON body `{ clerkUserId: string, email?: string }`. This endpoint is gated by `requireAdmin`: only an existing server-verified administrator can call it. On success it returns `201` with the created user info and emits `auth.admin.provisioning.granted`. No profile-update endpoint accepts a `role` field — roles are granted only through `AssignAdminRole`, which is behind `requireAdmin`.

## Contact and media access

Candidate profile contact and resume presentation is filtered by `apps/web/lib/marketplace/access.ts`; media routes check profile access server-side. Review these boundaries before adding new disclosure paths.
