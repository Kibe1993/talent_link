# Production Readiness Checklist — Talent Link / HR Assistant

**Last updated:** 2026-12-14
**Application:** Next.js 16.4.4 — single-service after Go backend removal
**Production URL:** https://talentlink-six.vercel.app
**Repository:** https://github.com/Kibe1993/talent_link.git
**Source of truth:** Supabase PostgreSQL + Supabase Storage (no Redis, no MongoDB)
**Auth:** Clerk (preserved; not weakened)

---

## 1. Pre-Deployment Manual Steps

### 1.1 Database Migrations

Run from the repo root with `DATABASE_URL` set to the Supabase session pooler (IPv4):

```bash
npm run db:migrate
```

Migrations to apply (in order):

| Migration | Purpose | Notes |
|-----------|---------|-------|
| `000010_rate_limit_buckets.js` | Rate limiting table (Supabase-based, replaces Redis) | Required before traffic |
| `000011_jobs.js` | Jobs table | Required for job postings |
| `000012_applications.js` | Job applications table | Required for apply flow |
| `000013_storage_buckets.sql` | Supabase Storage buckets + policies | **Run via Supabase dashboard SQL editor**, not node-pg-migrate |
| `000014_drop_orphaned_tables.js` | Drop `legacy_id_map` if empty | Run `verify-orphaned-tables.ts` first |
| `000023_candidate_publication_payments.js` | Candidate publication payments table, video constraint fix, candidate-publication package | Relaxes `packages.access_duration_days` CHECK to `>= 0` |

Verify orphaned tables are safe to drop:

```bash
npx tsx scripts/verify-orphaned-tables.ts
```

### 1.2 Supabase Storage Buckets

Created by migration `000013_storage_buckets.sql`. Confirm in Supabase dashboard that these buckets exist with the correct ACL:

| Bucket | ACL | Used for |
|--------|-----|----------|
| `candidate-photos` | public-read | Profile photos |
| `resumes` | private | Resume PDFs (signed URL only) |
| `certificates` | private | Certificates (entitlement-gated) |
| `national-ids` | admin-only | National IDs (admin/candidate-owner only) |
| `videos` | private | Candidate video introductions |

### 1.3 Backfill Existing Marketplace Data

If the file store (`data/store.json`) has existing data that needs to migrate to Supabase:

```bash
npx tsx scripts/backfill-marketplace.ts
```

Inspect the script before running — it is idempotent but should be run once.

### 1.4 Seed Demo Data (Optional)

To seed demo employers, jobs, and profiles in production:

```bash
node scripts/seed-dummy-employers.js
```

Already run once on 2026-12-10 — only re-run if data is missing.

---

## 2. Environment Variables

All variables must be set in **`.env.local`** at the repo root for local dev, and in the **Vercel project settings** for production.

| Variable | Purpose | Required in prod? |
|----------|---------|-------------------|
| `DATABASE_URL` or `SUPABASE_DATABASE_URL` | Supabase Postgres session pooler (IPv4, `*.pooler.supabase.com`) | ✅ Yes |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | ✅ Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (Storage + admin ops) | ✅ Yes |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key | ✅ Yes |
| `CLERK_SECRET_KEY` | Clerk secret key | ✅ Yes |
| `CLERK_AUTHORIZED_PARTIES` | Azp claim allowlist (Clerk middleware) | ✅ Yes |
| `SESSION_SECRET` | Session token signing (fail-fast in prod without Clerk) | ⚠️ Required only if not using Clerk |
| `RESEND_API_KEY` | Email sending via Resend | ✅ Yes (for notifications) |
| `PROVISIONING_ADMIN_ALLOWLIST` | Comma-separated Clerk user IDs allowed to provision admins | ✅ Yes |
| `WEB_ORIGIN` | Comma-separated allowed CORS origins | ✅ Yes |
| `NEXT_PUBLIC_SITE_URL` | Public site URL (used for absolute URLs in emails) | ✅ Yes |
| `CANDIDATE_PUBLICATION_FEE_CENTS` | Candidate profile publication fee in cents (default: `50000` = KES 500) | ⚠️ Optional — defaults to KES 500 if unset |

### Supabase connection gotcha

`DATABASE_URL` must point to the **session pooler** (`aws-1-eu-west-1.pooler.supabase.com`, IPv4), not the direct host (which is IPv6-only and unreachable from Vercel).

---

## 3. Vercel Configuration

- **Framework preset:** Next.js
- **Root directory:** `.` (repo root)
- **Build command:** `next build` (default)
- **Install command:** `npm install` (default)
- **Node version:** 22.x
- **Production URL:** https://talentlink-six.vercel.app
- **No Redis, no MongoDB, no Go backend** — single-service deployment

### Runtime gotchas on Vercel

- `process.cwd()` is read-only — writes go to `/tmp` (file store fallback only; production uses Supabase Storage)
- `/_next/image` returns 404 for non-optimized setups — `next.config.ts` now configures `images.remotePatterns` for Supabase, so optimization is enabled
- Clerk middleware requires a static top-level `export const config` (already present in `middleware.ts`)
- Clerk `azp` claim validation requires `CLERK_AUTHORIZED_PARTIES` + `WEB_ORIGIN` env vars

---

## 4. Architecture Decisions Enforced

- **Supabase PostgreSQL** is the authoritative database — no Redis, no MongoDB
- **Supabase Storage** is the persistent file storage — no `/tmp` on Vercel
- **Clerk authentication** preserved — no changes to auth flow, never weakened
- **File store** (`data/store.json`) demoted to dev-fallback only — production uses Supabase
- **Rate limiting** via Supabase PostgreSQL — not Redis
- **CSS Modules** preserved — no Tailwind introduced
- **No `any` types** — all TypeScript strict
- **Server components do not self-fetch** — call service layer directly (avoids Node.js deadlocks)
- **Admin detection** via `resolveAdminStatus` discriminated union (UI hint only; `requireAdmin` is authoritative)

---

## 5. Verification Commands

Run from the repo root:

```bash
npx tsc --noEmit          # type-check
npm run test              # vitest run (all tests)
npm run build             # next build
npm run lint              # eslint
```

### Expected results (2026-12-14)

- `npx tsc --noEmit` — clean ✅
- `npm run test` — 1013 tests pass (66 test files) ✅
- `npm run build` — all pages generated ✅
- `npm run lint` — 0 errors (41 pre-existing warnings) ✅

---

## 6. Production-Readiness Checklist

### Phase 0 — Admin & Auth Hardening
- [x] Unified admin detection (`resolveAdminStatus` discriminated union)
- [x] Secure admin provisioning with allowlist + audit log + self-guards
- [x] `SESSION_SECRET` fail-fast + Supabase-based rate limiting
- [x] Rate limiting on 6 server actions
- [x] Guarded JSON parsing (`safeParseJson`)
- [x] `getViewer` discriminated union + `getOptionalViewer`
- [x] Server-side absolute URLs (no self-fetch)
- [x] Dashboard statistics integrity (real `recentPayments`)
- [x] Route loading/error/not-found boundaries
- [x] Replaced 5 silent `catch{}` blocks with logged warnings

### Phase 1 — Payment Settlement
- [x] `settlementService.settlePayment` with idempotency + amount/owner validation
- [x] M-Pesa callback delegates to `settlementService`
- [x] PayPal capture route delegates to `settlementService`
- [x] Idempotency + entitlement unlock verification
- [x] Payment settlement contract tests (10 tests)

### Phase 2 — Data Persistence
- [x] `jobs` table migration
- [x] `applications` table migration + repository + service + API routes
- [x] Candidate profile persistence to Supabase
- [x] Saved candidates synced to Supabase
- [x] Supabase Storage module + bucket migration
- [x] File uploads to Storage + signed URL serving via `/media/*`
- [x] FTS search wiring with file store fallback
- [x] Landing page caching + file store `/tmp` retirement

### Phase 3 — Notifications & Email
- [x] Notifications module (repo + service + routes + event wiring)
- [x] Email pipeline via Resend with 4 templates
- [x] Candidate screening payments service + route
- [x] Candidate videos upload + serving via Supabase Storage
- [x] Orphaned tables verify-then-drop migration

### Phase 4 — Performance & Boundaries
- [x] Loading boundaries on data-heavy routes
- [x] Image optimization config (Supabase remote patterns, no `unoptimized: true`)
- [x] Code splitting + React Query removed from package.json
- [x] Onboarding memoization (`useMemo` for `detailsJson`) + `CandidateCard` wrapped in `React.memo`
- [x] Middleware API auth + ephemeral storage removal
- [x] Query optimization confirmation + Redis production enforcement

### Phase 5 — Documentation
- [x] This document (`docs/PRODUCTION_READINESS.md`)
- [x] `AGENTS.md` updated with new conventions

### Phase 6 — Candidate Onboarding & Pay-on-Publish
- [x] Migration `000023` — `candidate_publication_payments` table, video constraint fix, candidate-publication package
- [x] Video upload service — type-discriminated size limits (100 MB general / 150 MB guided), corrected `kind`/`language` domains, `deleteVideo` method
- [x] Publication validation service — video count ≥ 1 + compulsory fields check
- [x] Publication payment service — `initiate` (validation → pending check → checkout → persist) + `settle` (transactional with `FOR UPDATE` lock)
- [x] PayPal return page + M-Pesa webhook routing for candidate publication payments
- [x] Frontend — `VideoUploader` + `PaymentProviderSelect` components, `ReviewStep` publish gating
- [x] Server action `initiateCandidatePublication` — validation → draft persist → payment initiate → redirect
- [x] Draft persistence migrated to Supabase (`candidate_drafts` table via `upsertDraft`/`getDrafts`)
- [x] `completeCandidateOnboarding` marked `@deprecated` (retained for backward compatibility)
- [x] Rate limiting on publication payment initiation (10/hour per candidate)

---

## 7. Deferred Items (Not Blocking Production)

- **Suspense streaming** for dashboard sections — current loading boundaries use route-level `loading.tsx`; per-section Suspense streaming is a future enhancement
- **End-to-end (e2e) tests** — Playwright/Cypress suite not yet added; contract tests + DFX tests cover the critical paths
- **Per-section React Query migration** — React Query fully removed; if a caching layer is needed later, evaluate SWR or a Supabase-backed cache
- **Skill taxonomy import** — `taxonomyId` field exists on skill records but the taxonomy import pipeline is not yet wired
- **`completeCandidateOnboarding` removal** — marked `@deprecated` in favor of `initiateCandidatePublication`; retained for backward compatibility, scheduled for removal in a follow-up cleanup

---

## 8. DFX Test Suite

The `tests/dfx/` directory contains static and runtime tests that enforce production invariants. Run with `npm run test` (they are part of the suite).

| Test file | What it enforces |
|-----------|------------------|
| `code-splitting.test.ts` | `@tanstack/react-query` not in deps; `ClientProviders` does not wrap QueryClientProvider |
| `image-optimization.test.ts` | `next.config.ts` has `remotePatterns` for Supabase; no `unoptimized: true` |
| `no-relative-fetch.test.ts` | No relative-URL fetches in server code (`app/`, `lib/server/`) |
| `no-full-store-ops.test.ts` | No `store.load`/`store.persist` in production paths (`lib/server/`, `app/api/`) |
| `storage-acl.test.ts` | Supabase bucket ACLs (public-read, private, admin-only) |
| `session-secret.test.ts` | `SESSION_SECRET` fail-fast in prod without Clerk |
| `rate-limit.test.ts` | Rate limiting on server actions |
| `cors.test.ts` | CORS origin allowlist |
| `db-connection.test.ts` | Supabase connection (session pooler, IPv4) |
| `supabase-host.test.ts` | Supabase host validation |
| `parameterized-queries.test.ts` | SQL parameterization (no string concatenation) |
| `security-headers.test.ts` | Security headers in `next.config.ts` |

---

## 9. Rollback

If a deployment fails:

1. **Vercel rollback** — use the Vercel dashboard to redeploy the previous commit
2. **Database migrations** — `node-pg-migrate` does not auto-rollback; write a forward migration to undo changes if needed
3. **Storage buckets** — buckets are not dropped by migrations; policies can be re-applied via `000013_storage_buckets.sql`

---

**This document is the source of truth for production readiness. Update it whenever a new migration, env var, or manual step is added.**