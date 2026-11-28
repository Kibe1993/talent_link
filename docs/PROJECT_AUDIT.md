# Talent Link Repository Audit

Audit performed before the redesign work on 28 November 2026. This records the implementation present in this repository; it is not a claim that the full marketplace acceptance criteria are complete.

## Current architecture

- **Web:** Next.js 16.4.4 App Router, React 19, TypeScript, CSS Modules, Clerk, Lucide. Server components and server actions are used alongside client form components.
- **API:** Go 1.25.5 with Chi, JWT/JWKS verification, pgx, Goose migrations, and sqlc generated queries.
- **Data:** PostgreSQL/Neon currently contains identity, roles, Clerk webhook receipts, and counties. Marketplace records are separately stored by `apps/web/lib/marketplace/store.ts` in a local JSON store. These are not synchronized into PostgreSQL. Development initializes clearly labeled demo records and credentials; a new production store now starts empty and hides those demo credentials.
- **Authentication:** Clerk handles web sign-in. A web-side marketplace session/account layer also exists. Go verifies Clerk JWTs and persists identity/roles. Do not assume the marketplace account roles and Go `user_roles` are synchronized.
- **Payments:** Marketplace code contains M-Pesa and PayPal provider paths and payment-related tests. Live provider configuration and payment callback behavior require environment credentials. Current plan price and duration are deployment-configurable; there is no PostgreSQL entitlement schema or package management UI. Sandbox confirmation and sandbox endpoints are unavailable in production.
- **Candidate preferences:** Availability choices and the public talent-search visibility switch now persist in marketplace profiles. Existing JSON profiles migrate in place with visible/full-time defaults.
- **Uploads:** Marketplace upload helpers and protected media routes exist for resumes and photos. Production private storage and admin document review are not established.
- **Styling:** Global styles and per-page/component CSS Modules; existing visual identity is muted green, ivory, and clay. Header currently brands as “HR Assistant / Your Talent Link.”
- **Tests:** Vitest tests cover API client and marketplace accounts/payments/store behavior. Go tests cover auth, configuration, counties, HTTP, rate limiting, users, and webhook signatures.

## Implementation inventory

| Area | Current status | Evidence / required next action |
|---|---|---|
| Public homepage | Partially working | Homepage now has Talent Link branding, responsive navigation, working search, live marketplace featured talent, and an empty state without fabricated profiles. |
| Candidate registration | Partially working | `/get-started` and `/get-started/[account]` plus account actions exist; review and improve in candidate phase. |
| Employer registration | Partially working | Employer profile form and account actions exist; review persistence and role synchronization. |
| Candidate dashboard | Partially working | Candidate dashboard and profile/document actions exist. Availability and profile visibility now persist; skills/experience sections, applications, video, verification and document deletion remain outstanding. |
| Employer dashboard | Partially working | Employer dashboard and search exist; confirm authorization and entitlement enforcement before expanding. |
| Talent search | Partially working | `/hire`, `searchTalent`, and `HireFilters` work against JSON marketplace store; now filters availability and hides profiles opted out of search. Industry, education, salary, employment-status and pagination remain outstanding. |
| Saved candidates | Partially working | Employer saves persist in the marketplace JSON store, with a saved-candidates route and server-side employer checks. PostgreSQL persistence remains outstanding. |
| Candidate profiles | Partially working | `/talent/[id]`, `TalentCard`, access helpers and media routes exist. Availability, visibility, and upload removal now work; hidden profiles are blocked from profile/photo routes. Broader documents, video, verification, and structured experience history remain outstanding. |
| Payment system | Partially working | M-Pesa route, PayPal return, checkout, packages, payment helpers/tests exist; production verification and entitlement durability need audit. |
| Admin dashboard | Access gate only | `/admin` confirms the database-backed admin role and fails closed. Management screens and marketplace admin APIs are not implemented; Go currently exposes only an admin ping. |
| Authentication | Working for sign-in; partial marketplace integration | Clerk pages/proxy and Go JWT verification/webhooks exist; marketplace session roles remain a separate concern. |
| File uploads | Partially working | Upload helpers and protected resume/photo routes exist; no general private object-storage service or admin verification queue. |
| Responsive design | Partially implemented | CSS Modules exist; conduct page-by-page responsive review during redesign. |
| Jobs / vacancies | Partially working | `/jobs` and `/jobs/new` use real JSON-backed listings. Keyword/category/county/work-type filters and structured skills/experience/deadline fields now work. No applications workflow or PostgreSQL persistence yet. |
| API and database | Phase 0 working | Go API handles identity, health/readiness, counties, Clerk webhook, admin ping. Marketplace API/schema is not implemented. |

## Preservation and architectural risks

1. Keep existing route semantics (`/hire`, `/get-hired`, `/talent/[id]`, `/packages`, `/checkout`, `/jobs`) while adding the requested route names only as intentional aliases or new pages.
2. Keep marketplace JSON records intact. A future PostgreSQL consolidation needs an explicit import/migration plan, stable IDs, backups, and reconciliation; do not silently replace the local store.
3. Marketplace authorization is currently distinct from Go role authorization. Validate both paths before trusting paid access or admin actions.
4. Do not display package prices, candidate metrics, verification badges, or payment success unless backed by current configured data/provider confirmation.
5. External services need configuration: Clerk, direct Neon `DATABASE_URL`, M-Pesa, and PayPal. The repository's `.env.example` describes the expected variables.

## Immediate implementation sequence

1. Install the repository's web and Go dependencies (including Axios, TanStack Query, and react-toastify specified in the supplied brief).
2. Establish shared visual tokens and refresh the public brand/navigation while preserving existing destinations and Clerk/account controls.
3. Continue public routes and interactions by reusing marketplace queries/actions; then proceed to candidate, employer, entitlement, and admin work only after the backend/data boundaries are documented.

## Documentation follow-up

Existing architecture and developer documentation is under `docs/` and `docs/developer/`. The supplied brief calls for focused route, API, database, permissions, payments, testing, and design-system references. Update those documents as each phase changes actual behavior; avoid describing planned marketplace features as shipped.
