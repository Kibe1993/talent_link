# Admin Dashboard — Data Flow Reference

This document describes the end-to-end data flow for each admin page in the Talent Link application. All admin pages are Server Components in `apps/web/app/admin/` that fetch data from the Go API at `apps/api/` via the admin API client in `apps/web/lib/admin/api.ts`.

## Authentication Gate

Every admin page is wrapped in `AdminAccessGuard` (`components/admin/admin-access-guard.tsx`), a Server Component that performs a three-tier auth check:

1. **Clerk configured** — `clerkConfigured` from `lib/config.ts` is true.
2. **Token present** — `auth().getToken()` returns a non-null JWT.
3. **Admin ping OK** — `GET /v1/admin/ping` returns 200.

If any tier fails, the guard renders a denied state with a sign-in link. All admin API endpoints are gated server-side by the `requireAdmin` middleware, which checks the `role:admin` claim in the Clerk JWT.

## Frontend Fetching Pattern

All admin data fetching follows this pattern:

```
Server Component (page.tsx)
  → auth().getToken()
  → fetchAdminX(token, params)    [lib/admin/api.ts]
    → fetch(apiUrl(path), { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
    → response.json() or readProblem(response) → AdminApiError
  → render with real data or AdminErrorState
```

Mutations follow this pattern:

```
Client Component (admin-action-button.tsx / admin-form-modal.tsx)
  → useAuth().getToken()
  → mutationFn(token, ...args)    [lib/admin/api.ts]
    → fetch(apiUrl(path), { method, body, headers: { Authorization: `Bearer ${token}` } })
  → router.refresh()              [triggers Server Component re-render → re-fetch]
```

Every mutation on the Go API side writes an `audit_log` entry within the same database transaction as the state change.

---

## Page 1: Dashboard Overview (`/admin`)

| Field | Value |
|---|---|
| **Route** | `/admin` |
| **Server Component** | `apps/web/app/admin/page.tsx` |
| **Endpoints** | `GET /v1/admin/stats`, `GET /v1/admin/activity` |
| **Query params** | none |
| **Response (stats)** | `AdminStats` — `{ totalCandidates, totalEmployers, pendingVerifications, activePackages, revenueCents }` |
| **Response (activity)** | `{ items: AdminActivityEntry[] }` — up to 10 most-recent audit entries |
| **UI components** | `AdminAccessGuard`, `StatTile`, `EmptyState`, `DashboardShell` |
| **Error handling** | `AdminErrorState` with no fabricated metrics; StatTiles show 0 when empty |

---

## Page 2: Candidates (`/admin/candidates`)

| Field | Value |
|---|---|
| **Route** | `/admin/candidates` |
| **Server Component** | `apps/web/app/admin/candidates/page.tsx` |
| **Endpoints** | `GET /v1/admin/candidates` (list) |
| **Query params** | `search`, `verificationStatus`, `accountStatus`, `page`, `pageSize` |
| **Response** | `PaginationEnvelope<AdminCandidateListItem>` — `{ items, page, pageSize, total, nextCursor }` |
| **UI components** | `AdminAccessGuard`, `AdminPageHeader`, `AdminTable`, `AdminActionButton`, `Pagination` |
| **Error handling** | `AdminErrorState` with retry link |

### Mutations

| Action | Endpoint | Method | Body | Audit `action_type` |
|---|---|---|---|---|
| Verify | `PATCH /v1/admin/candidates/:id/verify` | PATCH | none | `candidate.verify` |
| Suspend | `PATCH /v1/admin/candidates/:id/suspend` | PATCH | none | `candidate.suspend` |
| Activate | `PATCH /v1/admin/candidates/:id/activate` | PATCH | none | `candidate.activate` |
| Delete | `DELETE /v1/admin/candidates/:id` | DELETE | none | `candidate.delete` |

**Mutation flow:** `AdminActionButton` (client) → `verifyCandidate`/`suspendCandidate`/`activateCandidate`/`deleteCandidate` → Go API → `pgx.BeginTx` → state change + `InsertAuditLog` → commit → `router.refresh()`

---

## Page 3: Employers (`/admin/employers`)

| Field | Value |
|---|---|
| **Route** | `/admin/employers` |
| **Server Component** | `apps/web/app/admin/employers/page.tsx` |
| **Endpoints** | `GET /v1/admin/employers` (list) |
| **Query params** | `search`, `accountStatus`, `page`, `pageSize` |
| **Response** | `PaginationEnvelope<AdminEmployerListItem>` |
| **UI components** | `AdminAccessGuard`, `AdminPageHeader`, `AdminTable`, `AdminActionButton`, `Pagination` |
| **Error handling** | `AdminErrorState` with retry link |

### Mutations

| Action | Endpoint | Method | Body | Audit `action_type` |
|---|---|---|---|---|
| Suspend | `PATCH /v1/admin/employers/:id/suspend` | PATCH | none | `employer.suspend` |
| Activate | `PATCH /v1/admin/employers/:id/activate` | PATCH | none | `employer.activate` |

**Self-suspend guard:** The Go API returns `409 Conflict` if an admin attempts to suspend their own employer account (`ErrCannotSuspendSelf`).

---

## Page 4: Verification Queue (`/admin/verification`)

| Field | Value |
|---|---|
| **Route** | `/admin/verification` |
| **Server Component** | `apps/web/app/admin/verification/page.tsx` |
| **Endpoints** | `GET /v1/admin/verification-queue` (list) |
| **Query params** | `page`, `pageSize` |
| **Response** | `PaginationEnvelope<VerificationQueueEntry>` |
| **UI components** | `AdminAccessGuard`, `AdminPageHeader`, `AdminTable`, `AdminActionButton`, `Pagination` |
| **Error handling** | `AdminErrorState` with retry link |

### Mutations

| Action | Endpoint | Method | Body | Audit `action_type` |
|---|---|---|---|---|
| Approve | `PATCH /v1/admin/verification/:id` | PATCH | `{ decision: "approved" }` | `verification.approve` |
| Reject | `PATCH /v1/admin/verification/:id` | PATCH | `{ decision: "rejected", reason: "..." }` | `verification.reject` |

**Reject requires reason:** The `AdminActionButton` for reject uses `requiresReason={true}`, which blocks submission client-side without a reason. The Go API also enforces this server-side (`ErrReasonRequired`).

**Self-review guard:** The Go API returns `409 Conflict` if an admin attempts to review their own submission (`ErrCannotReviewOwn`).

---

## Page 5: Payments (`/admin/payments`)

| Field | Value |
|---|---|
| **Route** | `/admin/payments` |
| **Server Component** | `apps/web/app/admin/payments/page.tsx` |
| **Endpoints** | `GET /v1/admin/payments` (list + revenue summary) |
| **Query params** | `status`, `page`, `pageSize` |
| **Response** | `AdminPaymentsResponse` — `{ items: AdminPaymentTransaction[], page, pageSize, total, revenueSummary: { totalRevenueCents, transactionCount, refundTotalCents } }` |
| **UI components** | `AdminAccessGuard`, `AdminPageHeader`, `StatTile`, `AdminFilters`, `AdminTable`, `AdminActionButton`, `Pagination` |
| **Error handling** | `AdminErrorState` with retry link; revenue summary shows 0 (not fabricated) |

### Mutations

| Action | Endpoint | Method | Body | Audit `action_type` |
|---|---|---|---|---|
| Refund | `POST /v1/admin/payments/:id/refund` | POST | `{ reason: "..." }` | `payment.refund` |

**Refund eligibility:** The refund button only renders on transactions with `status === "completed"` or `status === "paid"`. The Go API enforces this server-side (`ErrNotRefundable` → `409 Conflict`).

**Status translation:** The Go API translates `paid` → `completed` for the frontend filter parameter and response.

---

## Page 6: Packages (`/admin/packages`)

| Field | Value |
|---|---|
| **Route** | `/admin/packages` |
| **Server Component** | `apps/web/app/admin/packages/page.tsx` |
| **Endpoints** | `GET /v1/admin/packages` (list) |
| **Query params** | none |
| **Response** | `{ items: AdminPackage[] }` |
| **UI components** | `AdminAccessGuard`, `AdminPageHeader`, `AdminTable`, `AdminModalTrigger`, `AdminActionButton` |
| **Error handling** | `AdminErrorState` with retry link |

### Mutations

| Action | Endpoint | Method | Body | Audit `action_type` |
|---|---|---|---|---|
| Create | `POST /v1/admin/packages` | POST | `Omit<AdminPackage, "id"|"createdAt"|"updatedAt">` | `package.create` |
| Update | `PATCH /v1/admin/packages/:id` | PATCH | `Partial<AdminPackage>` | `package.update` |
| Delete | `DELETE /v1/admin/packages/:id` | DELETE | none | `package.delete` |

**Form fields:** name, priceCents, currency, accessDurationDays, contactUnlockLimit, packageType, description, permittedFeatures (one per line in textarea).

**Validation:** name non-empty, priceCents > 0, accessDurationDays > 0, contactUnlockLimit >= -1. Enforced server-side (`ErrValidation` → `400`).

**Tier-change guard:** The Go API blocks tier changes on packages with active entitlements (`ErrTierChangeBlocked` → `409`).

**Delete guard:** The Go API blocks deletion of packages with active entitlements (`ErrHasActiveEntitlements` → `409`).

---

## Page 7: Categories (`/admin/categories`)

| Field | Value |
|---|---|
| **Route** | `/admin/categories` |
| **Server Component** | `apps/web/app/admin/categories/page.tsx` |
| **Endpoints** | `GET /v1/admin/categories` (list) |
| **Query params** | none |
| **Response** | `{ items: AdminCategory[] }` |
| **UI components** | `AdminAccessGuard`, `AdminPageHeader`, `AdminTable`, `AdminModalTrigger`, `AdminActionButton` |
| **Error handling** | `AdminErrorState` with retry link |

### Mutations

| Action | Endpoint | Method | Body | Audit `action_type` |
|---|---|---|---|---|
| Create | `POST /v1/admin/categories` | POST | `{ name, type }` | `category.create` |
| Update | `PATCH /v1/admin/categories/:id` | PATCH | `{ name?, type?, active? }` | `category.update` |
| Delete | `DELETE /v1/admin/categories/:id` | DELETE | none | `category.delete` |

**Form fields:** name (text, required), type (select: industry/occupation/skill).

**Validation:** name non-empty, type in `{industry, occupation, skill}`. Enforced server-side (`ErrValidation` → `400`).

**Delete guard:** The Go API blocks deletion of categories in use by candidate profiles (`ErrCategoryInUse` → `409`).

---

## Page 8: Audit Log (`/admin/audit-log`)

| Field | Value |
|---|---|
| **Route** | `/admin/audit-log` |
| **Server Component** | `apps/web/app/admin/audit-log/page.tsx` |
| **Endpoints** | `GET /v1/admin/audit-log` (list) |
| **Query params** | `action`, `page`, `pageSize` |
| **Response** | `PaginationEnvelope<AuditLogEntry>` |
| **UI components** | `AdminAccessGuard`, `AdminPageHeader`, `AdminFilters`, `AdminTable`, `Pagination` |
| **Error handling** | `AdminErrorState` with retry link |

**No mutations:** The audit log is append-only. No edit/delete/modify controls are present on any entry.

**Ordering:** Entries are ordered most-recent-first.

---

## Data Flow Summary Table

| Page | GET Endpoints | Mutations | Audit Entries |
|---|---|---|---|
| `/admin` | `/v1/admin/stats`, `/v1/admin/activity` | none | none |
| `/admin/candidates` | `/v1/admin/candidates` | verify, suspend, activate, delete | `candidate.*` |
| `/admin/employers` | `/v1/admin/employers` | suspend, activate | `employer.*` |
| `/admin/verification` | `/v1/admin/verification-queue` | approve, reject | `verification.*` |
| `/admin/payments` | `/v1/admin/payments` | refund | `payment.refund` |
| `/admin/packages` | `/v1/admin/packages` | create, update, delete | `package.*` |
| `/admin/categories` | `/v1/admin/categories` | create, update, delete | `category.*` |
| `/admin/audit-log` | `/v1/admin/audit-log` | none | none |

## Error Handling

All admin API errors follow RFC 7807 Problem Details format. The `AdminApiError` class in `lib/admin/api.ts` captures the `status`, `message` (from `problem.detail`), and `code` (from `problem.code`).

| HTTP Status | Error Code | Meaning |
|---|---|---|
| 400 | `validation_error` | Invalid input (e.g., priceCents=0, empty name) |
| 401 | `unauthorized` | Missing or invalid token |
| 403 | `forbidden` | Token valid but not admin role |
| 404 | `not_found` | Entity does not exist |
| 409 | `conflict` | State conflict (already suspended, self-suspend, tier change blocked, etc.) |
| 500 | `internal_error` | Unexpected server error |

On any error, the page renders `AdminErrorState` with the error message and an optional retry link to re-fetch the page.