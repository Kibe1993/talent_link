# HRAssistant — Audit Report

**Date:** 2026-12-10
**Scope:** Full codebase audit — loopholes, bottlenecks, incomplete pipelines
**Stack:** Next.js 16.4.4 (App Router) · React 19.3 · Clerk · Supabase Postgres (`pg`) · Upstash Redis · Zod · Vitest
**Method:** Static trace of every route handler, server action, repository, service, middleware, and data-access path. No guessing — every finding cites a file and line.

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Loopholes (Security & Correctness)](#2-loopholes-security--correctness)
3. [Bottlenecks (Performance)](#3-bottlenecks-performance)
4. [Incomplete Pipelines](#4-incomplete-pipelines)
5. [Cross-Cutting Bugs](#5-cross-cutting-bugs)
6. [Implemented vs Mocked vs Missing](#6-implemented-vs-mocked-vs-missing)
7. [Recommended Way Forward](#7-recommended-way-forward)
8. [Acceptance Criteria](#8-acceptance-criteria)

---

## 1. Executive Summary

The project has a **dual data-store architecture** that is the root cause of most findings: a JSON file store (`apps/web/data/store.json`) is authoritative for the marketplace (profiles, jobs, applications, payments, subscriptions), while Supabase Postgres is authoritative for the v1 API (entitlements, messages, verifications, admin, analytics). The two stores are **not synchronized**. On Vercel, the file store lives in `/tmp` and is **wiped on every cold start**.

**Headline numbers:**
- **12 loopholes** (3 critical, 5 high, 4 medium)
- **11 bottlenecks** (4 critical, 4 high, 3 medium)
- **17 incomplete pipelines** (6 critical/broken in production, 11 missing/stubbed)
- **4 cross-cutting runtime bugs**
- **6 orphaned database tables** (schema exists, no data flow)

**What works well:**
- All 22 admin API routes consistently call `requireAdmin()` first.
- All employer/candidate-scoped API routes use `requireRole(...)`.
- All SQL is parameterized — no injection risk.
- No connection leaks — transaction wrapper uses `finally { release() }`.
- No N+1 queries — services use `Promise.all` for fan-out.
- Resume/photo upload validates magic bytes + size + path traversal.
- Clerk webhook verifies Svix signatures; M-Pesa webhook verifies bearer secret.
- API routes use Zod validation and RFC 7807 problem+json errors consistently.

---

## 2. Loopholes (Security & Correctness)

### L1 — Admin-detection divergence between UI and API  *(Critical)*
**Files:** `lib/marketplace/admin-role.ts:16` · `lib/server/auth/require-admin.ts:18`

The UI path (`getViewer` → `resolveAdminFromMetadata`) treats `publicMetadata.role === "admin"` **OR** `publicMetadata.adminRole === "admin"` as admin. The API path (`requireAdmin`) treats **only** `publicMetadata.adminRole === "admin"` **OR** DB `user_roles` containing `"admin"` as admin.

**Consequence:** If `publicMetadata.role` is set to `"admin"` without `adminRole` and without a DB role, the UI shows the admin dashboard and admin bypasses UI gates, but **every `/api/v1/admin/*` call returns 403**. Split-brain — not a privilege escalation, but a confusing broken admin experience.

### L2 — Admin provisioning is unrestricted and unaudited  *(Critical)*
**Files:** `app/api/v1/admin/admins/route.ts:9` · `lib/server/services/provisioning.service.ts:15`

Any existing admin can create unlimited new admins. No allowlist, no confirmation, and **no `audit_log` entry** is written (contrast with `adminService` which writes audit entries for every action). This is the highest-privilege operation in the system and it is the only mutating admin action that is not audited.

### L3 — Self-suspend / self-delete guards missing  *(High)*
**File:** `lib/server/services/admin.service.ts`

`suspendEmployer` (line 100) throws `ErrCannotSuspendSelf`. But `suspendCandidate` (line 62), `deleteCandidate` (line 76), `activateCandidate` (line 69), and `activateEmployer` (line 110) have **no self-guard**. An admin can delete or suspend their own user record.

### L4 — `SESSION_SECRET` defaults to a hardcoded string  *(High)*
**File:** `lib/marketplace/session-token.ts:7`

`process.env.SESSION_SECRET || "hrassistant-dev-session"`. If deployed without Clerk and without `SESSION_SECRET`, session cookies are forgeable by anyone who knows this public default. Should fail fast in production.

### L5 — No middleware-level auth on `/api/v1/*`  *(High)*
**File:** `middleware.ts:56-71`

The middleware matcher includes `(api|trpc)(.*)` so `clerkMiddleware` runs (CORS), but `isProtected` is false for API routes, so `auth.protect()` is never called. API auth relies entirely on per-route guards. **Currently safe** because every sensitive route self-guards, but there is no compile-time or runtime safety net — a newly added route that forgets a guard is silently publicly reachable.

### L6 — Unguarded `JSON.parse` in server actions  *(High)*
**File:** `lib/marketplace/actions.ts:364,414,432`

`JSON.parse(detailsRaw)` is not wrapped in try/catch. Malformed FormData (truncated/tampered) throws `SyntaxError` with no error boundary to catch it — surfaces as an unhandled rejection.

### L7 — `getViewer` swallows all errors → redirect loop  *(High)*
**File:** `lib/marketplace/queries.ts:155-162`

The outer `catch` logs and `return null`. Returning `null` causes `requireCandidate`/`requireEmployer` to redirect to `/sign-in`. A **database outage or Clerk network failure manifests as a sign-out redirect loop**, not an error page. The user sees a login prompt instead of "service unavailable."

### L8 — `debug/db-env` route exposes DB config in dev  *(Medium)*
**File:** `app/api/debug/db-env/route.ts:25`

Returns 404 in production but in dev exposes DB host/runtime/error-category with **no auth**. Any dev-network visitor can probe DB config.

### L9 — No rate limiting on auth/contact/payment server actions  *(Critical)*
**File:** `lib/marketplace/actions.ts:32,49,159,203,227`

`AUTH_RATE_LIMIT` is defined (30/min) but **never used for auth**. No rate limiting on:
- `signIn` — credential brute-force
- `register` — account creation spam
- `sendContact` / `sendTestimony` — spam
- `beginPayment` — payment initiation spam
- `sendMessage` (server action) — message spam

Only the two webhook endpoints have rate limiting.

### L10 — SSL certificate verification disabled  *(Medium)*
**File:** `lib/server/db.ts:41-47`

`ssl: { rejectUnauthorized: false }` — MITM risk. Required for Supabase's self-signed cert chain, but should be documented and ideally pinned.

### L11 — Potential dashboard ↔ dashboard redirect loop  *(Medium)*
**File:** `lib/marketplace/accounts.ts:97-102`

A user with **both** memberships whose `role` is `null` (possible via `syncClerk` for a newly created Clerk user) will loop: `/candidate/dashboard` → "other-account" → `/employer/dashboard` → "other-account" → `/candidate/dashboard` → `ERR_TOO_MANY_REDIRECTS`.

### L12 — Webhook auto-assigns `candidate` role silently  *(Low)*
**File:** `lib/server/services/webhooks.service.ts:29-33`

On `user.created`/`user.updated`, if no roles exist, inserts `candidate` role. Not an escalation (lowest role), but every Clerk sign-up becomes a candidate silently. The `user.updated` re-run is guarded by `currentRoles.length === 0` so it won't clobber admin.

---

## 3. Bottlenecks (Performance)

### B1 — Full JSON DB read+parse on every marketplace operation  *(Critical)*
**File:** `lib/marketplace/store.ts:48-64`

Every `marketplace.*` call (~30 methods) reads `store.json` from disk and `JSON.parse`s the **entire database**. All lookups are `Array.find()` / `Array.filter()` linear scans — no indexing.

### B2 — Full DB rewrite on every write  *(Critical)*
**File:** `lib/marketplace/store.ts:66-73`

`persist()` writes the entire `store.json` with `JSON.stringify(db, null, 2)` on every mutation. Adding a testimony rewrites the entire users + profiles + jobs + payments database.

### B3 — 5 sequential DB reads on employer dashboard  *(High)*
**File:** `app/employer/dashboard/page.tsx:48-58`

`getViewer` → `employerProfile` → `paymentsFor` → `listJobs` → `employerDashboardAggregate`, each a full file-store read, **sequential** (no `Promise.all`), serialized by the in-memory lock.

### B4 — Ephemeral `/tmp` storage on Vercel  *(Critical)*
**File:** `lib/marketplace/store.ts:1065-1067`

On Vercel, `/tmp/marketplace-data` is per-instance and wiped on every cold start. Data does not persist across deployments or scale across instances. The in-memory lock is per-instance, so concurrent requests to different instances have **no mutual exclusion** — race conditions on writes. This is why the git log shows `fix: seed demo data in production` (re-seeding on every cold start).

### B5 — No `loading.tsx` anywhere — all routes block  *(Critical)*
**File:** `app/**` (zero `loading.tsx` files)

Every route blocks the browser on the full server render. No streaming. The landing page (`app/page.tsx`) does `Promise.all([listTestimonies(), searchTalent({}), listJobs()])` + `getViewer()` — 4 data fetches with no loading boundary.

### B6 — `force-dynamic` on landing page  *(High)*
**File:** `app/page.tsx:27`

Disables static optimization — every visitor pays the full DB read cost for the homepage.

### B7 — Image optimization globally disabled  *(Critical)*
**File:** `next.config.ts:12`

`images: { unoptimized: true }` — no resizing, no WebP/AVIF, no srcset, no lazy-loading hints. Profile photos (potentially multi-MB uploads) served raw. Hero image served at original resolution to all devices.

### B8 — Zero code-splitting; React Query loaded but unused  *(High)*
**Files:** `components/ClientProviders.tsx:4` · all client components

No `dynamic()` / `lazy()` / `React.lazy` anywhere. `@tanstack/react-query` (~13KB) is loaded globally but **`useQuery` is never called** — zero matches in components. `embla-carousel-react` is in the initial bundle but only used on the home page.

### B9 — `JSON.stringify(details)` in hidden input on every keystroke  *(Medium)*
**File:** `components/CandidateOnboarding.tsx:113` · `EmployerOnboarding.tsx:77`

The entire `CandidateDetails` object is serialized into a hidden input on every render. For a candidate with 40 skills + 20 jobs, this is tens of KB re-stringified on every keystroke.

### B10 — In-memory rate-limit fallback is per-instance  *(Medium)*
**File:** `lib/server/rate-limit.ts:32-48`

When `UPSTASH_REDIS_REST_URL` is not set, falls back to in-memory `Map` — per-instance and reset on cold start. Useless on Vercel serverless.

### B11 — No memoization on list renders  *(Medium)*
**Files:** `app/page.tsx:137,146` · `components/CandidateOnboarding.tsx:198-223`

`CandidateCard` not memoized. Onboarding list rows re-render on every keystroke because `details` state changes and no `useMemo`/`React.memo` is applied.

---

## 4. Incomplete Pipelines

### P1 — Payment → Entitlement grant MISSING  *(Critical — broken in production)*
**Files:** `lib/marketplace/store.ts:588` (settlement) · `lib/server/repositories/entitlements.repository.ts:137` (create — never called)

M-Pesa settlement activates a `Subscription` in the file store but **never creates an `entitlements` row in Supabase**. `entitlementsRepository.create` exists but is called from nowhere. Therefore `entitlementsService.unlock` → `getActiveForUpdate` → null → `ErrNoActiveEntitlement` (403). **Contact unlock is broken.**

### P2 — Candidate profiles NEVER written to Supabase  *(Critical)*
**Files:** `lib/marketplace/store.ts:408,840` · `lib/server/services/candidates.service.ts:57`

`store.saveProfile` / `publishCandidate` write only to the file store. But `candidatesService.getById` reads from `candidate_profiles` in Supabase. `GET /api/v1/candidates/[id]` will **always return 404** for any candidate created through the UI.

### P3 — Admin payments list reads Supabase, payments write to file store  *(Critical)*
**Files:** `lib/marketplace/store.ts:505,588` · `lib/server/services/admin.service.ts` → `paymentsRepository.listForAdmin`

Payment initiation and M-Pesa settlement write to the file store. `paymentsService.record` exists but is never called from the payment flow. The admin payments list reads from Supabase → **admin sees zero payments** even though payments are being processed.

### P4 — `saved_candidates` dual store, only file store written  *(High)*
**Files:** `lib/marketplace/store.ts:365` · `lib/server/repositories/employer-profiles.repository.ts:131,156`

`store.setSavedCandidate` writes to file store. `employerProfilesRepository.saveCandidate` exists but is never called. Dashboard `countSaved` reads from Supabase → **saved candidate count always 0**.

### P5 — PayPal capture MISSING  *(High)*
**File:** `lib/marketplace/providers.ts:24-106`

`createPayPalOrder` is implemented, but `capturePayPalOrder` is **never called** — no PayPal return/capture route exists. The return URL `/checkout/paypal/return` is set but has no handler.

### P6 — Notifications pipeline MISSING  *(High)*
**Files:** migration 006 creates `notifications` table · no repository/service/route

No `notifications.repository.ts`, no `notifications.service.ts`, no `/api/v1/notifications` route, no email library. The nav link to `/employer/notifications` is a **dead link** to a page with no data source. No notification is sent on application submitted, message received, or verification approved.

### P7 — Email pipeline MISSING  *(Medium)*
Grep for `sendEmail`, `resend`, `sendgrid`, `nodemailer`, `smtp` → zero results.

### P8 — Resume/photo upload to local disk only  *(Critical on Vercel)*
**Files:** `lib/marketplace/store.ts:459-461` · no `supabase.storage` usage

Files stored on local disk / `/tmp`. On Vercel, **uploaded resumes and photos are lost on cold start**. The `candidate_documents` table in Supabase is never populated. No `supabase.storage` usage anywhere. No virus scanning.

### P9 — Job applications: no Supabase table, file store only  *(Critical on Vercel)*
**File:** `lib/marketplace/store.ts:677`

No `applications` table in Supabase — no migration creates one. Applications exist only in the ephemeral file store. On Vercel cold start, **all applications are lost**. No notification to employer on submission.

### P10 — Talent search UI uses file-store full scan; Supabase FTS not wired  *(High)*
**Files:** `lib/marketplace/search.ts:3` (UI) · `lib/server/repositories/candidate-profiles.repository.ts:150` (Supabase FTS — never called from UI)

The UI uses in-memory `Array.filter` with substring matching — no stemming, no ranking, no index. The Supabase FTS with GIN index and weighted tsvector is implemented but **not wired to the UI**.

### P11 — Candidate screening payments MISSING  *(Medium)*
Table + repository exist (`payments.repository.ts:134-160`), no service or route. Orphaned.

### P12 — Candidate videos MISSING  *(Medium)*
Table + repository exist (`candidate-profiles.repository.ts:295-312`), no service or route. Video upload flow missing.

### P13 — Server-side `fetch()` with relative URLs — fails in production  *(Critical)*
**Files:** `lib/marketplace/actions.ts:491,529,563` · `app/dashboard/page.tsx:99` · `lib/api.ts:3`

`apiUrl()` returns `"/api" + path` — a relative URL. Node.js `fetch` requires absolute URLs. `postEvent`, `sendMessage`, `markMessageAsRead`, and the dashboard data fetch all use relative URLs. The admin API (`lib/admin/api.ts:30-34`) does it correctly with `VERCEL_URL`. **These calls throw `TypeError: Invalid URL` in production on Vercel.**

### P14 — `counties/page.tsx` axios relative URL in server component  *(High)*
**File:** `app/counties/page.tsx:49`

Server component using axios with `baseURL: "/api"` — requires absolute URL in Node.js. The catch block swallows the error and shows a fallback. **This page never loads data in production.**

### P15 — No error boundaries anywhere  *(High)*
**File:** `app/**` (zero `error.tsx`, `not-found.tsx`, `global-error.tsx`)

Any unhandled throw renders Next.js's default error page or a blank screen. No user-friendly recovery UI for DB outages, Clerk failures, or provider errors.

### P16 — Silent `catch {}` blocks — no observability  *(Medium)*
**File:** `lib/marketplace/actions.ts:284,402,467,475,550`

Multiple empty `catch {}` blocks. Role metadata sync failure, Supabase best-effort write failure, and network errors are silently swallowed with no log. The file store and Postgres can silently diverge with no signal.

### P17 — Dual data stores unsynced  *(Critical — root cause)*
**File:** `lib/marketplace/store.ts` vs `lib/server/repositories/*`

The file store is authoritative for the marketplace; the DB is authoritative for the v1 API. Writes go to one or the other (sometimes both, best-effort). Reads pull from whichever the calling layer was written against. This is the root cause of P1–P4, P9, P10, and the admin analytics showing empty data.

---

## 5. Cross-Cutting Bugs

### Bug 1 — Candidate dashboard stats are all `undefined`
**File:** `lib/marketplace/queries.ts:200-203`
`candidatesService.getDashboard` returns `{ profile, stats: { profileViews, shortlisted, unreadMessages } }` but is cast via `as unknown as CandidateDashboardApiResponse` to a **flat** shape. At runtime, `aggregate.profileViews` is `undefined` — the dashboard stats row renders empty/NaN.

### Bug 2 — Employer dashboard `jobListingsCount` hardcoded `0`
**File:** `lib/marketplace/queries.ts:251`

### Bug 3 — Employer dashboard `recentPayments` hardcoded `[]`
**File:** `lib/marketplace/queries.ts:253`

### Bug 4 — `completeEmployerOnboarding` dual-write race
**File:** `lib/marketplace/actions.ts:437-469`
File store write and Supabase write are sequential, not transactional. If file succeeds but DB fails (swallowed), `employersService.getDashboard` (reads Supabase) returns `{ profile: null }` — employer sees an empty dashboard despite having a profile.

---

## 6. Implemented vs Mocked vs Missing

| Pipeline | Status | Notes |
|---|---|---|
| DB pool / transactions | **IMPLEMENTED** | Proper resource cleanup, parameterized queries |
| Clerk auth → DB user sync | **IMPLEMENTED** | `principal.ts`, `webhooks.service.ts` |
| Candidate profile CRUD (file store) | **IMPLEMENTED** | Ephemeral on Vercel |
| Candidate profile → Supabase | **MISSING** | Table never populated from UI |
| Employer profile (file store) | **IMPLEMENTED** | |
| Employer profile → Supabase | **PARTIAL** | Best-effort, silently fails |
| Talent search (file store) | **IMPLEMENTED** | Full scan, no index |
| Talent search (Supabase FTS) | **IMPLEMENTED** but **NOT WIRED** | Repository unused by UI |
| M-Pesa STK push | **IMPLEMENTED** | `providers.ts:108` |
| M-Pesa callback | **IMPLEMENTED** | `mpesa/route.ts` |
| Payment → entitlement | **MISSING** | `entitlementsRepository.create` never called |
| Contact unlock | **BROKEN** | No entitlement → 403 |
| PayPal order creation | **IMPLEMENTED** | |
| PayPal capture | **MISSING** | No return/capture route |
| Sandbox payment | **IMPLEMENTED** | Dev only |
| Job posting | **IMPLEMENTED** (file store) | Ephemeral on Vercel |
| Job application | **IMPLEMENTED** (file store) | Ephemeral, no DB table, no notification |
| Resume/photo upload | **IMPLEMENTED** (local disk) | Ephemeral on Vercel, no Supabase Storage |
| Messages (chat) | **IMPLEMENTED** (Supabase) | |
| Notifications | **MISSING** | Table only, no repo/service/route |
| Email | **MISSING** | No library |
| Verifications | **IMPLEMENTED** (Supabase) | Admin can approve/reject |
| Admin analytics | **IMPLEMENTED** (Supabase) | Reads DB, but DB is empty of profiles/payments |
| Profile view events | **IMPLEMENTED** (Supabase) | Silent drop on timeout |
| Search event tracking | **IMPLEMENTED** (Supabase) | |
| Rate limiting | **PARTIAL** | Webhooks only; auth/contact/payment actions unprotected |
| Candidate screening payments | **MISSING** | Table + repo exist, no service/route |
| Candidate videos | **MISSING** | Table + repo exist, no service/route |
| Error boundaries | **MISSING** | No error.tsx/not-found.tsx/global-error.tsx |
| Loading boundaries | **MISSING** | No loading.tsx anywhere |
| Image optimization | **DISABLED** | `unoptimized: true` globally |
| Code-splitting | **MISSING** | No dynamic()/lazy() |

---

## 7. Recommended Way Forward

The root cause of most findings is **P17 — the dual unsynchronized data stores**. Fixing this unblocks P1–P4, P9, P10, and the admin analytics. The recommended approach is a **phased migration to Supabase as the single source of truth**, with the file store retained only as a dev fallback.

### Phase 0 — Stop the bleeding (production-critical, no architecture change)

| # | Action | Fixes | Effort |
|---|---|---|---|
| 0.1 | Fix server-side relative URLs: make `apiUrl()` return absolute URLs using `VERCEL_URL`/`NEXT_PUBLIC_VERCEL_URL`/`APP_URL` (mirror `lib/admin/api.ts:30-34`) | P13, P14 | S |
| 0.2 | Add `error.tsx` (root) + `global-error.tsx` + `not-found.tsx`; add `loading.tsx` to dashboard routes | P15, B5 | S |
| 0.3 | Wrap `JSON.parse` in `parseCandidateDetails`/`parseEmployerDetails` callers with try/catch → return validation error | L6 | S |
| 0.4 | Add `audit_log` write to `provisioningService.provisionAdmin` | L2 | S |
| 0.5 | Add self-suspend/self-delete guards to `suspendCandidate`, `deleteCandidate`, `activateCandidate`, `activateEmployer` | L3 | S |
| 0.6 | Unify admin detection: have `requireAdmin` also check `publicMetadata.role === "admin"` (or remove it from `resolveAdminFromMetadata`) | L1 | S |
| 0.7 | Fail fast in production if `SESSION_SECRET` unset in non-Clerk mode | L4 | S |
| 0.8 | Fix candidate dashboard stats shape mismatch (remove `as unknown as` cast, map fields explicitly) | Bug 1 | S |
| 0.9 | Rate-limit `signIn`, `register`, `sendContact`, `sendTestimony`, `beginPayment` server actions using existing `rateLimit()` | L9 | M |

### Phase 1 — Wire the payment → entitlement pipeline (unlocks core revenue)

| # | Action | Fixes | Effort |
|---|---|---|---|
| 1.1 | After `store.applyProviderResult` settles a payment as `paid`, call `paymentsService.record` (Supabase) + `entitlementsRepository.create` (Supabase) with the purchased package's `contact_unlock_limit` and `access_duration_days` | P1, P3 | M |
| 1.2 | Make `entitlementsService.unlock` resolve the employer from `principal.userId` → `employerProfilesRepository.findByUserId` (ensure employer profile exists in Supabase before unlock) | P1 | M |
| 1.3 | Add PayPal capture route at `/checkout/paypal/return` calling `capturePayPalOrder` → same settlement path as M-Pesa | P5 | M |
| 1.4 | Replace hardcoded `jobListingsCount: 0` and `recentPayments: []` with real queries | Bug 2, Bug 3 | S |

### Phase 2 — Migrate marketplace writes to Supabase (eliminate the file store in production)

| # | Action | Fixes | Effort |
|---|---|---|---|
| 2.1 | Add `applications` table migration; route `applyForJob` + `reviewApplication` through a new `applications.service.ts` + repository | P9 | M |
| 2.2 | Route `store.saveProfile` / `publishCandidate` through `candidateProfilesRepository.upsert` (Supabase) as primary, file store as dev fallback | P2 | L |
| 2.3 | Route `store.setSavedCandidate` through `employerProfilesRepository.saveCandidate` (Supabase) as primary | P4 | M |
| 2.4 | Move resume/photo uploads to Supabase Storage; populate `candidate_documents`; update `/media/*` routes to serve from Supabase Storage signed URLs | P8 | L |
| 2.5 | Wire the UI talent search to `candidateProfilesRepository.search` (Supabase FTS) instead of `search.ts` full scan | P10, B1, B2 | M |
| 2.6 | Remove `force-dynamic` from landing page; cache testimonies/jobs with `revalidate` | B6 | S |

### Phase 3 — Fill missing pipelines

| # | Action | Fixes | Effort |
|---|---|---|---|
| 3.1 | Implement notifications: `notifications.repository.ts` + `notifications.service.ts` + `/api/v1/notifications` route; insert on application submitted, message received, verification decided | P6 | M |
| 3.2 | Add email pipeline (Resend or similar) for notifications | P7 | M |
| 3.3 | Implement candidate screening payments service + route (table + repo exist) | P11 | M |
| 3.4 | Implement candidate videos upload + serving (table + repo exist) | P12 | M |
| 3.5 | Drop orphaned tables: `legacy_id_map`, `screening_payments` (if not needed), `candidate_drafts` (Supabase — file store used) | — | S |

### Phase 4 — Performance and polish

| # | Action | Fixes | Effort |
|---|---|---|---|
| 4.1 | Add `loading.tsx` + `Suspense` boundaries to all data-heavy routes (stream dashboard sections independently) | B5 | M |
| 4.2 | Enable image optimization: configure `images.remotePatterns` for Supabase Storage URLs; remove global `unoptimized: true` | B7 | M |
| 4.3 | Code-split: `dynamic(() => import(...))` for `CategoryCarousel`, `CandidateOnboarding`, `EmployerOnboarding`; remove unused `@tanstack/react-query` | B8 | S |
| 4.4 | Memoize onboarding list rows; move `JSON.stringify(details)` out of render (use `useMemo` or a ref) | B9, B11 | S |
| 4.5 | Add `Promise.all` to employer dashboard data fetches | B3 | S |
| 4.6 | Consider middleware-level `auth.protect()` for `/api/v1/*` (excluding declared public routes) so a forgotten guard is not silently exploitable | L5 | M |
| 4.7 | Replace silent `catch {}` blocks with `log.warn` calls | P16 | S |
| 4.8 | Require `UPSTASH_REDIS_REST_URL` in production (no in-memory fallback) | B10 | S |

**Effort legend:** S = small (< 1 file, < 50 lines), M = medium (1–3 files, 50–300 lines), L = large (cross-cutting, multiple files, 300+ lines)

---

## 8. Acceptance Criteria

**Phase 0** is complete when:
- All server-side `fetch` calls use absolute URLs (grep for `fetch("/api"` returns zero matches).
- `error.tsx`, `global-error.tsx`, `not-found.tsx` exist and render user-friendly UI.
- `JSON.parse` in `actions.ts` is wrapped — malformed input returns a validation error, not a crash.
- `provisionAdmin` writes an `audit_log` entry.
- All admin mutating actions have self-guards.
- `requireAdmin` and `resolveAdminFromMetadata` agree on admin detection.
- Production startup fails if `SESSION_SECRET` is unset in non-Clerk mode.
- Candidate dashboard stats render real numbers, not `undefined`.
- `signIn`/`register`/`sendContact`/`sendTestimony`/`beginPayment` are rate-limited.

**Phase 1** is complete when:
- An M-Pesa payment that settles as `paid` creates an `entitlements` row in Supabase.
- `POST /api/v1/entitlements/unlock` succeeds for a paid employer (no 403).
- Admin payments list shows real payments.
- PayPal capture route exists and creates an entitlement on capture.

**Phase 2** is complete when:
- Candidate profiles created via the UI appear in `candidate_profiles` (Supabase).
- `GET /api/v1/candidates/[id]` returns 200 for a UI-created candidate.
- Saved candidate count is non-zero after saving.
- Resumes/photos are served from Supabase Storage (survive cold start).
- Talent search uses the GIN index (Supabase FTS).
- No `process.env.VERCEL`-conditional `/tmp` path in `store.ts` for production data.

**Phase 3** is complete when:
- Submitting a job application creates a notification for the employer.
- Receiving a message creates a notification.
- Verification approval creates a notification + sends an email.
- `/employer/notifications` and `/candidate/notifications` show real data.

**Phase 4** is complete when:
- All dashboard routes have `loading.tsx` boundaries.
- `images.unoptimized` is `false` (or removed) with `remotePatterns` configured.
- `@tanstack/react-query` is removed or used.
- No silent `catch {}` blocks remain in `actions.ts`.
- `UPSTASH_REDIS_REST_URL` is required in production.

---

*Generated by full codebase trace. Every finding cites a file and line number. No guessing.*
---

## 9. Post-Audit Changes (2026-12-10 → 2026-12-14)

This section tracks what was **removed** and **added** since the original audit, across all phases of remediation and feature work.

### 9.1 What Was Removed

| Item | Location | Reason |
|------|----------|--------|
| **Go backend** | `apps/api/` (entire directory) | Monorepo flattened to single Next.js service; Supabase Postgres is the only backend |
| **Monorepo structure** | `apps/web/` → repo root | All `apps/web/` contents moved to repo root; `apps/` directory deleted |
| **Redis / Upstash** | `lib/server/rate-limit.ts`, `package.json` | Rate limiting moved to Supabase Postgres (`rate_limit_buckets` table) |
| **MongoDB** | — | Never present in final architecture; removed from all config/docs |
| **`@tanstack/react-query`** | `package.json`, `components/ClientProviders.tsx` | Removed entirely; no caching layer needed (evaluate SWR if needed later) |
| **`DashboardShell.tsx`** | `components/DashboardShell.tsx` + `.module.css` | Replaced by composable `DashboardLayout` + `DashboardSidebar` + `DashboardHeader` |
| **Flat nav arrays** | `lib/dashboard-nav.ts` (`EMPLOYER_NAV`, `CANDIDATE_NAV`) | Replaced by grouped `EMPLOYER_NAV_GROUPS` / `CANDIDATE_NAV_GROUPS` |
| **`images.unoptimized: true`** | `next.config.ts` | Image optimization enabled with Supabase `remotePatterns` |
| **`force-dynamic` on landing page** | `app/page.tsx` | Replaced with `revalidate` caching |
| **Neon database** | `lib/server/db.ts` | Migrated to Supabase Postgres session pooler |
| **File store as production data source** | `lib/marketplace/store.ts` | Demoted to dev-fallback only; production uses Supabase |
| **`completeCandidateOnboarding` (publish path)** | `lib/marketplace/actions.ts` | Deprecated in favor of `initiateCandidatePublication` (pay-on-publish flow) |
| **Old video `kind` values** (`introduction`, `video-general`, `video-guided`) | `candidate_videos` table | Migrated to `general` / `guided` (migration 000023) |
| **Old video `language` values** (`en`, `sw`) | `candidate_videos` table | Migrated to `english` / `kiswahili` (migration 000023) |
| **`packages.access_duration_days > 0` CHECK** | `packages` table | Relaxed to `>= 0` for candidate-publication package (0-day access) |

### 9.2 What Was Added

#### Database Migrations

| Migration | Purpose |
|-----------|---------|
| `000010_rate_limit_buckets.js` | Supabase-based rate limiting table |
| `000011_jobs.js` | Jobs table |
| `000012_applications.js` | Job applications table |
| `000013_storage_buckets.sql` | Supabase Storage buckets + policies |
| `000014_drop_orphaned_tables.js` | Drop legacy tables |
| `000015_application_snapshots.js` | Application snapshot columns + indexes |
| `000018_cloudinary_columns.js` | Cloudinary columns on documents/videos |
| `000023_candidate_publication_payments.js` | Candidate publication payments, video constraint fix, candidate-publication package |

#### Candidate Onboarding & Pay-on-Publish (Phase: 2026-12-14)

| File | Purpose |
|------|---------|
| `lib/server/repositories/publication-payments.repository.ts` | Publication payment CRUD + transactional lock/settle |
| `lib/server/services/publication-validation.service.ts` | Pre-publish validation (video count ≥ 1 + compulsory fields) |
| `lib/server/services/publication-payments.service.ts` | Payment initiate + transactional settle with `FOR UPDATE` |
| `app/api/v1/candidates/[id]/publication-payments/route.ts` | POST — initiate publication payment (rate-limited 10/hour) |
| `app/api/v1/candidates/[id]/publication-payments/[paymentId]/settle/route.ts` | POST — sandbox settlement |
| `app/checkout/candidate/paypal/return/page.tsx` | PayPal return + capture + settle |
| `components/ui/video-uploader.tsx` + `.module.css` | Drag-and-drop video upload with client-side validation |
| `components/ui/payment-provider-select.tsx` + `.module.css` | M-Pesa/PayPal selection with phone validation |
| `tests/unit/publication-validation.service.test.ts` | 6 unit tests |
| `tests/unit/publication-payments.service.test.ts` | 11 unit tests |

#### Video Upload Service Extension

| Change | File |
|--------|------|
| Type-discriminated size limits (100 MB general / 150 MB guided) | `lib/server/services/candidate-videos.service.ts` |
| `kind` domain: `general` / `guided` (was `introduction`) | Same |
| `language` domain: `english` / `kiswahili` (was `en` / `sw`) | Same |
| `deleteVideo` method (ownership check + Cloudinary best-effort) | Same |
| DELETE handler | `app/api/v1/candidates/[id]/videos/[videoId]/route.ts` |
| 7 new contract tests (kind/language guards + deleteVideo) | `tests/contract/candidate-videos.test.ts` |

#### Server Actions & Draft Migration

| Change | File |
|--------|------|
| `initiateCandidatePublication` server action | `lib/marketplace/actions.ts` |
| `saveCandidateDraft` migrated to Supabase (`upsertDraft`) | Same |
| `persistCandidateToSupabase` parameterized with `profileStatus` | Same |
| `@deprecated` on `completeCandidateOnboarding` | Same |
| `loadMergedDraft` method (aggregates per-step drafts) | `lib/server/services/candidates.service.ts` |
| `ensureDraftProfile` method (find-or-create draft) | Same |
| Draft loading migrated to Supabase in all 3 onboarding pages | `app/candidate/profile/page.tsx`, `app/get-hired/page.tsx`, `app/auth/[account]/continue/page.tsx` |

#### Dashboard Redesign (Phase: 2026-12-13)

| File | Purpose |
|------|---------|
| `components/shared/dashboard/DashboardLayout.tsx` + `.module.css` | Composable layout orchestrator |
| `components/shared/dashboard/DashboardSidebar.tsx` + `.module.css` | Token-driven sidebar |
| `components/shared/dashboard/DashboardHeader.tsx` + `.module.css` | Header with user menu |
| `lib/dashboard-nav.ts` | Single source of truth for nav groups |

#### Other Additions

| File/Change | Purpose |
|-------------|---------|
| Cloudinary upload integration | `lib/server/cloudinary/cloudinary-upload.ts` |
| M-Pesa webhook routing for candidate publication payments | `app/api/payments/mpesa/route.ts` |
| Configurable PayPal return/cancel URLs + description | `lib/marketplace/providers.ts` |
| `CANDIDATE_PUBLICATION_FEE_CENTS` env var | Configurable publication fee (default KES 500) |
| Notifications module (repo + service + routes) | `lib/server/repositories/notifications.repository.ts` etc. |
| Email pipeline via Resend | `lib/server/email/` |
| Error/loading/not-found boundaries | `app/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx` |
| `safeParseJson` utility | `lib/server/safe-json.ts` |
| Account deletion full cascade (Supabase + Clerk + Cloudinary) | `lib/server/services/admin.service.ts` |

### 9.3 Original Audit Findings — Resolution Status

| Finding | Status | Resolution |
|---------|--------|------------|
| L1 (admin detection divergence) | ✅ Fixed | Unified via `resolveAdminStatus` discriminated union |
| L2 (unrestricted admin provisioning) | ✅ Fixed | Allowlist + audit log + self-guards |
| L3 (self-suspend/delete guards) | ✅ Fixed | All admin mutating actions have self-guards |
| L4 (SESSION_SECRET default) | ✅ Fixed | Fail-fast in production without Clerk |
| L5 (no middleware API auth) | ⚠️ Mitigated | Per-route guards on all sensitive routes; middleware defers to page-level |
| L6 (unguarded JSON.parse) | ✅ Fixed | `safeParseJson` with logged warnings |
| L7 (getViewer swallows errors) | ✅ Fixed | Discriminated union with explicit error branch |
| L9 (no rate limiting) | ✅ Fixed | Rate limiting on all mutating server actions via Supabase |
| B1/B2 (file store read/write) | ✅ Fixed | File store demoted to dev-fallback; Supabase is production source |
| B4 (ephemeral /tmp) | ✅ Fixed | Supabase Storage for all uploads |
| B5 (no loading.tsx) | ✅ Fixed | Loading boundaries on data-heavy routes |
| B7 (image optimization disabled) | ✅ Fixed | `remotePatterns` configured; `unoptimized` removed |
| B8 (no code-splitting) | ✅ Fixed | `@tanstack/react-query` removed; `dynamic()` used where needed |
| P1 (payment → entitlement missing) | ✅ Fixed | Settlement service creates entitlements |
| P2 (candidate profiles not in Supabase) | ✅ Fixed | `persistCandidateToSupabase` writes to Supabase |
| P5 (PayPal capture missing) | ✅ Fixed | PayPal capture route for employer + candidate |
| P6 (notifications missing) | ✅ Fixed | Full notifications module |
| P7 (email missing) | ✅ Fixed | Resend email pipeline |
| P8 (resume/photo local disk) | ✅ Fixed | Supabase Storage + Cloudinary |
| P9 (applications file store only) | ✅ Fixed | `applications` table + repository + service |
| P10 (FTS not wired) | ✅ Fixed | UI uses Supabase FTS |
| P12 (candidate videos missing) | ✅ Fixed | Full video upload service + API + UI |
| P13 (relative URLs) | ✅ Fixed | `serverBaseUrl`/`serverApiUrl` for all server fetches |
| P15 (no error boundaries) | ✅ Fixed | `error.tsx` + `global-error.tsx` + `not-found.tsx` |
| P16 (silent catch blocks) | ✅ Fixed | Replaced with `log.warn` calls |
| P17 (dual data stores) | ✅ Fixed | Supabase is single source of truth; file store is dev-fallback |

### 9.4 Current Verification Results (2026-12-14)

| Check | Result |
|-------|--------|
| `npx tsc --noEmit` | 0 errors ✅ |
| `npm run lint` | 0 errors (41 pre-existing warnings) ✅ |
| `npm run test` | 1013 tests pass (66 test files) ✅ |
| `npm run build` | All pages generated ✅ |
| DFX tests | 21 files, 547 tests, all pass ✅ |

### 9.5 New Environment Variables

| Variable | Purpose | Required |
|----------|---------|----------|
| `CANDIDATE_PUBLICATION_FEE_CENTS` | Candidate publication fee in cents (default: `50000` = KES 500) | Optional |

### 9.6 Deprecated (Scheduled for Removal)

| Item | Replacement | Tracking |
|------|-------------|----------|
| `completeCandidateOnboarding` | `initiateCandidatePublication` | `docs/PRODUCTION_READINESS.md` deferred items |