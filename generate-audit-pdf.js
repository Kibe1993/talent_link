const PDFDocument = require("pdfkit");
const fs = require("fs");

const doc = new PDFDocument({ size: "A4", margin: 50 });
const out = fs.createWriteStream("audit-report.pdf");
doc.pipe(out);

const W = doc.page.width - 100;
let y = 50;

function checkSpace(h) { if (y + h > doc.page.height - 50) { doc.addPage(); y = 50; } }
function h1(text) { checkSpace(40); doc.fontSize(20).font("Helvetica-Bold").text(text, 50, y); y += 32; }
function h2(text) { checkSpace(30); doc.fontSize(14).font("Helvetica-Bold").text(text, 50, y); y += 22; }
function h3(text) { checkSpace(25); doc.fontSize(11).font("Helvetica-Bold").text(text, 50, y); y += 18; }
function p(text, opts = {}) { doc.fontSize(9).font("Helvetica").fillColor(opts.color || "#111"); const lines = doc.widthOfString(text) > W ? doc.heightOfString(text, { width: W }) : 12; checkSpace(lines + 4); doc.text(text, 50, y, { width: W }); y += lines + 4; doc.fillColor("#111"); }
function bullet(text) { checkSpace(14); doc.fontSize(9).font("Helvetica").text(`• ${text}`, 60, y, { width: W - 10 }); y += 12; }
function gap(h = 8) { y += h; }
function sev(text, color) { checkSpace(16); doc.fontSize(9).font("Helvetica-Bold").fillColor(color).text(text, 50, y, { width: W }); y += 14; doc.fillColor("#111"); }
function tableRow(cols, widths) { checkSpace(16); let x = 50; cols.forEach((c, i) => { doc.fontSize(8).font("Helvetica").text(c, x, y, { width: widths[i] - 5 }); x += widths[i]; }); y += 14; }
function divider() { checkSpace(10); doc.moveTo(50, y).lineTo(50 + W, y).strokeColor("#ccc").stroke(); y += 8; }

const RED = "#c0392b", ORANGE = "#e67e22", YELLOWB = "#f39c12", GREEN = "#27ae60", BLUE = "#2980b9";

// === COVER ===
doc.fontSize(28).font("Helvetica-Bold").fillColor("#1a1a2e").text("HRAssistant", 50, 120);
doc.fontSize(22).fillColor("#16213e").text("Comprehensive Application Audit Report", 50, 160);
doc.fontSize(11).font("Helvetica").fillColor("#555").text("Security  |  Database  |  Traffic Resilience  |  Duplication  |  Concurrency  |  Recurring Tasks", 50, 195);
doc.fontSize(10).text(`Date: ${new Date().toISOString().slice(0,10)}`, 50, 230);
doc.text("Repository: Kibe1993/talent_link (HRAssistant)", 50, 245);
doc.text("Stack: Next.js 16 + Supabase PostgreSQL + Clerk Auth + Cloudinary", 50, 260);
doc.text("Auditor: CodeArts Agent (GLM-5.2)", 50, 275);
doc.moveTo(50, 300).lineTo(50 + W, 300).strokeColor("#1a1a2e").lineWidth(1.5).stroke();
doc.fontSize(10).fillColor("#333").text("This report covers six audit areas with findings prioritized by severity.", 50, 320);
doc.text("Each finding includes file paths, line numbers, descriptions, and recommended fixes.", 50, 335);
y = 370;

// === EXECUTIVE SUMMARY ===
h1("1. Executive Summary");
p("This audit examined the HRAssistant Next.js application across six critical areas: security, database optimization, traffic resilience, duplication protection, concurrency handling, and recurring tasks. The application demonstrates strong fundamentals in SQL injection prevention, file upload validation, and payment idempotency, but has critical gaps in rate limiting coverage, background processing, and payment bypass code that require immediate attention.");
gap();
h3("Severity Summary");
tableRow(["Area", "Critical", "High", "Medium", "Low"], [180, 80, 80, 80, 80]);
tableRow(["Security", "1", "1", "6", "7"], [180, 80, 80, 80, 80]);
tableRow(["Database", "2", "9", "18", "11"], [180, 80, 80, 80, 80]);
tableRow(["Traffic Resilience", "5", "8", "5", "0"], [180, 80, 80, 80, 80]);
tableRow(["Duplication & Concurrency", "0", "1", "10", "9"], [180, 80, 80, 80, 80]);
tableRow(["Recurring Tasks", "2", "2", "7", "1"], [180, 80, 80, 80, 80]);
tableRow(["TOTAL", "10", "21", "46", "28"], [180, 80, 80, 80, 80]);
gap();
h3("Top 5 Critical Findings (Fix Immediately)");
sev("1. [CRITICAL] Publication fee payment bypass — candidates publish for free", RED);
p("   lib/marketplace/actions.ts:1151-1165 — Hardcoded bypass skips payment provider, marks payment as paid, publishes profile.");
sev("2. [CRITICAL] ~50 API routes have no rate limiting", RED);
p("   app/api/v1/**/route.ts — Video uploads, job applications, messages, contact unlocks, polling endpoints all unprotected.");
sev("3. [CRITICAL] No background processing — all heavy ops block the request thread", RED);
p("   Video uploads (150MB), email sends, PDF parsing all synchronous. No queue infrastructure exists.");
sev("4. [CRITICAL] External fetch calls to PayPal/M-Pesa have no timeout", RED);
p("   lib/marketplace/providers.ts:47,63,96,111,134,146 — Bare fetch with no AbortController. Can hang indefinitely.");
sev("5. [CRITICAL] FAQ falsely claims daily stale-profile cleanup job exists", RED);
p("   app/faq/page.tsx:15 — Promised scheduled job does not exist. No cron, no pg_cron, no background worker.");

doc.addPage(); y = 50;

// === SECURITY ===
h1("2. Security Audit");

h2("2.1 Authentication & Authorization");
sev("[MEDIUM] Admin fallback grants access on metadata alone during DB outage", ORANGE);
p("File: lib/server/auth/require-admin.ts:13-33");
p("When requireAuth() fails due to ErrDatabaseUnavailable, the code falls back to checking only Clerk's publicMetadata. If a user's Clerk metadata has role: 'admin', they gain admin access even though the DB (authoritative source) is unreachable.");
p("Fix: Fail closed during DB outages. Return ErrForbidden or 503 instead of metadata-only trust.");
gap();
sev("[LOW] Admin middleware checks auth but not authorization", BLUE);
p("File: middleware.ts:90-94 — admin routes call auth.protect() but not role check. Defense-in-depth: add role check in middleware for /admin(.*) routes.");
gap();
p("Positive: requireRole correctly checks principal.roles.includes(role). All admin API routes call requireAdmin(). No auth bypass paths found.");

h2("2.2 SQL Injection");
p("Positive: All 16 repository files use parameterized queries ($1, $2, ...) exclusively. ILIKE search queries use '%' || $1 || '%' with bound parameters. DFX test tests/dfx/parameterized-queries.test.ts enforces no ${...} interpolation in SQL. No raw SQL construction with user input found.");
gap();
sev("[LOW] Dynamic column name in updateDetails (safe but flagged)", BLUE);
p("File: candidate-profiles.repository.ts:339 — column is always hardcoded, never user input. Consider adding allowlist assertion as defense-in-depth.");

h2("2.3 Input Validation");
sev("[MEDIUM] Video upload route lacks zod schema validation", ORANGE);
p("File: app/api/v1/candidates/[id]/videos/route.ts:21-69 — durationSeconds parsed without bounds checking. Add zod schema, clamp to 0-3600.");
gap();
p("Positive: No dangerouslySetInnerHTML anywhere. File uploads use magic-byte checks (%PDF, JPEG, PNG, WebP, MP4, WebM), size limits, blocked extensions. Zod schemas used consistently.");

h2("2.4 Rate Limiting");
sev("[HIGH] Many mutating API endpoints lack rate limiting", ORANGE);
p("Only 4 of ~55 API routes have rate limiting. Missing on: applications, messages, unlock, video upload, screening-payments, events, notifications, all admin mutating routes.");
p("Fix: Add rateLimit() to every mutating API route. Use per-user keys for authenticated actions.");
gap();
sev("[MEDIUM] Rate limit fallback uses in-memory store with no cross-instance coordination", ORANGE);
p("File: lib/server/rate-limit.ts:18-37 — On serverless (Vercel), each function instance has its own memory. Ineffective when DB is down.");
gap();
p("Positive: 17 server actions have rate limiting (signIn, register, beginPayment, sendMessage, etc.). Per-IP via x-forwarded-for.");

h2("2.5 Secrets & Sensitive Data");
sev("[MEDIUM] Error messages leak internal failure details to clients", ORANGE);
p("File: lib/marketplace/actions.ts:157,242,590,603,1008 — Raw internal error messages (DB connection details, SQL errors) surfaced to client. Log server-side, return generic message.");
gap();
p("Positive: Logger redacts secrets via SECRET_KEYS blocklist. .env* gitignored. SESSION_SECRET fails fast in prod. HMAC-SHA256 with timingSafeEqual. httpOnly + sameSite=lax + secure cookies. scrypt password hashing. Signed URLs for private buckets.");

h2("2.6 File Upload Security");
sev("[MEDIUM] MIME type trusted from client for Cloudinary uploads", ORANGE);
p("File: lib/server/media/media-upload.service.ts:49,71 — Derive MIME from magic-byte check result, not client-provided value. Fix actions.ts:1788 hardcoded application/octet-stream.");
gap();
p("Positive: No path traversal (buildStorageKey uses UUIDs + fixed enum + crypto.randomUUID). Size limits enforced. Files in Supabase Storage private buckets, never in public/. No process.cwd() writes.");

h2("2.7 CORS & Headers");
sev("[MEDIUM] No Content-Security-Policy header", ORANGE);
p("File: next.config.ts:3-9 — CSP is the strongest XSS defense. Add: default-src 'self'; script-src 'self' 'unsafe-inline' <clerk>; img-src 'self' https://*.supabase.co https://res.cloudinary.com data:; frame-ancestors 'none'.");
gap();
p("Positive: HSTS with preload. X-Frame-Options: DENY. X-Content-Type-Options: nosniff. CORS rejects disallowed origins with 403. DFX tests enforce headers.");

h2("2.8 CSRF Protection");
p("Positive: Server Actions use 'use server' directive (built-in CSRF protection). SameSite=Lax cookies. CORS enforcement in middleware.");
sev("[LOW] API routes have no explicit CSRF protection", BLUE);
p("Next.js API routes don't have automatic CSRF protection. SameSite=Lax mitigates. Add Origin/Referer check for full protection.");

h2("2.9 Critical Security Finding");
sev("[CRITICAL] Publication fee payment bypass in initiateCandidatePublication", RED);
p("File: lib/marketplace/actions.ts:1151-1165");
p("The server action contains a hardcoded bypass that creates a publication payment, immediately marks it as paid, and publishes the candidate's profile — without ever contacting the payment provider. Any authenticated candidate can publish for free, bypassing the KES 500 fee.");
p("Fix: Replace bypass with publicationPaymentsService.initiate() and redirect to checkoutUrl. This is leftover test/dev code — P0 fix.");

doc.addPage(); y = 50;

// === DATABASE ===
h1("3. Database Audit");

h2("3.1 Indexes & Query Performance");
p("87 indexes identified across 28 migrations. Comprehensive coverage on most tables, but critical gaps exist:");
gap();
sev("[CRITICAL] Missing index on profile_views(viewer_id) — full table scan", RED);
p("File: events.repository.ts:66-72 — Query: SELECT count(DISTINCT candidate_id) FROM profile_views WHERE viewer_id = $1. No index on viewer_id. Called on every employer analytics dashboard load.");
p("Fix: CREATE INDEX profile_views_viewer_idx ON profile_views (viewer_id, viewer_role);");
gap();
sev("[HIGH] Missing index on user_roles(role) — admin list queries scan all roles", ORANGE);
p("Files: candidate-profiles.repository.ts:452, employer-profiles.repository.ts:282, users.repository.ts:111");
p("Fix: CREATE INDEX user_roles_role_idx ON user_roles (role);");
gap();
sev("[HIGH] Missing index on entitlements(status) alone — global active count scans", ORANGE);
p("File: entitlements.repository.ts:107-112 — Admin stats endpoint runs on every dashboard load.");
p("Fix: CREATE INDEX entitlements_status_only_idx ON entitlements (status);");
gap();
sev("[HIGH] ILIKE with leading wildcard — cannot use B-tree index", ORANGE);
p("Files: candidate-profiles.repository.ts:455, employer-profiles.repository.ts:284 — ILIKE '%' || $1 || '%' forces full scan.");
p("Fix: Install pg_trgm extension, create GIN trigram indexes: USING gin (name gin_trgm_ops).");
gap();
sev("[HIGH] SELECT * on candidate_profiles fetches heavy tsvector + jsonb", ORANGE);
p("File: candidate-profiles.repository.ts:133,145,157,169,230 — search_tsv (generated tsvector) transferred from DB even though service strips it.");
p("Fix: Replace SELECT * with explicit column lists excluding search_tsv.");
gap();
sev("[HIGH] Unbounded list queries — no LIMIT on 14 list endpoints", ORANGE);
p("listSavedCandidates, listUnlocked, findByEmployer (payments), listForCandidate (applications/messages), listForJob, listPending (verifications), listDocuments, listVideos — all return unbounded result sets.");
p("Fix: Add LIMIT $N OFFSET $M with sensible defaults (50).");

h2("3.2 Connection Pooling");
sev("[HIGH] SSL certificate verification disabled", ORANGE);
p("File: lib/server/db.ts:46 — ssl: { rejectUnauthorized: false } allows MITM attacks. Required for Supabase pooler but should be documented.");
gap();
sev("[MEDIUM] Pool max: 10 hardcoded, not configurable", ORANGE);
p("File: lib/server/db.ts:43 — Low for production under load. Supabase Pro supports 200 concurrent sessions.");
gap();
p("Positive: Transaction handling releases connections properly (try/catch/finally with client.release()). No connection leak risk.");

h2("3.3 N+1 Query Problems");
sev("[HIGH] verifyCandidate loops over pending verifications with per-row UPDATE", ORANGE);
p("File: admin.service.ts:81-92 — N pending verifications = N UPDATE queries. Fix: Batch into single UPDATE ... WHERE candidate_id = $2 AND status = 'pending'.");
gap();
sev("[MEDIUM] Correlated subquery for photo URL in candidate search", ORANGE);
p("File: candidate-profiles.repository.ts:170-172 — Executes once per result row. Fix: Use LEFT JOIN LATERAL or batch query.");
gap();
p("Positive: Dashboard aggregates use Promise.all for parallel queries. No N+1 in admin stats, employer/candidate dashboards, analytics, trends.");

h2("3.4 Transaction Usage");
p("Positive: 12 service methods correctly use transactions: settlement, refund, verifyCandidate, deleteCandidate/Employer, unlock, decide, applyClerkEvent, provisionAdmin, packages, registration/publication payments.");
gap();
sev("[HIGH] Notification dedup is not atomic — race condition", ORANGE);
p("File: notifications.service.ts:23-56 — existsByEvent and create run as separate queries without transaction. Concurrent requests can both pass check and both insert.");
p("Fix: Use INSERT ... ON CONFLICT DO NOTHING with unique index, or wrap in transaction with SELECT FOR UPDATE.");

h2("3.5 Migration Safety");
sev("[HIGH] Migration 000017 has NO down function", ORANGE);
p("File: migrations/000017_employer_verification_subject.js — Drops/recreates constraints, adds columns, backfills data. Not reversible.");
gap();
sev("[MEDIUM] RLS enabled on all tables but NO policies created", ORANGE);
p("File: migrations/000016_rls_and_email_unique.js:16-18 — RLS with no policies denies all access via anon/authenticated keys. App works via direct Postgres connection (bypasses RLS). Risk if client-side Supabase queries are ever added.");

h2("3.6 Critical Database Bug");
sev("[CRITICAL] Message list query returns empty when unreadOnly=false", RED);
p("File: messages.repository.ts:35-45,47-57");
p("WHERE clause: ($2 = true AND m.read = false). When unreadOnly=false: (false AND ...) = false for all rows. Returns empty list.");
p("Fix: Change to: WHERE m.candidate_id = $1 AND ($2 = false OR m.read = false)");

doc.addPage(); y = 50;

// === TRAFFIC RESILIENCE ===
h1("4. Traffic Resilience");

h2("4.1 Rate Limiting Coverage");
sev("[CRITICAL] ~50 API routes have no rate limiting", RED);
p("Including: POST /applications, POST /messages, POST /videos (150MB upload), POST /unlock, POST /screening-payments, GET /notifications/unread-count (polling), all admin mutating routes.");
gap();
sev("[HIGH] Server actions without rate limiting", ORANGE);
p("deleteAccount (multi-table transaction + external deletes), saveProfile (Cloudinary upload), postJob, applyToJobV2, parseResume (CPU-heavy PDF parsing), completeEmployerOnboarding.");
gap();
sev("[CRITICAL] In-memory rate limit fallback per-invocation on serverless", RED);
p("File: rate-limit.ts:18 — Map is per-instance. On Vercel, each invocation is fresh. Zero protection when DB is down.");

h2("4.2 Caching Strategy");
sev("[HIGH] No cross-request caching of expensive reads", ORANGE);
p("searchTalent, dashboard aggregates, analytics, trends all hit DB uncached on every request. No unstable_cache, no ISR, no SWR. No @tanstack/react-query (removed).");
p("Fix: Add unstable_cache with revalidate tags for search and dashboard data. Use ISR for public pages.");

h2("4.3 Error Handling");
p("Positive: API routes use toProblem() for RFC 7807 problem+json with correct status codes. ZodErrors→400, unknown→500.");
gap();
sev("[MEDIUM] Silent error swallowing masks DB outages", ORANGE);
p("candidateDashboardAggregate catch {} returns zeroed dashboard. unwrapViewer returns null (shows sign-in instead of 503). M-Pesa webhook catch {} returns 200 on malformed body.");

h2("4.4 Connection Pool & Query Timeouts");
sev("[HIGH] No per-query statement_timeout", ORANGE);
p("File: db.ts — pg.Pool has no statement_timeout. Slow queries hold connections indefinitely. Only DB probe and eventsService have explicit timeouts.");
p("Fix: Set statement_timeout in pool config or per-query.");

h2("4.5 Resource Limits");
sev("[CRITICAL] 150MB body size + full buffering of video uploads into memory", RED);
p("File: next.config.ts:13 (proxyClientMaxBodySize: 157286400), candidate-videos.service.ts:127 — Buffer.from(await file.arrayBuffer()) loads 150MB into RAM. Concurrent uploads can exhaust heap.");
gap();
sev("[HIGH] Video size limits inconsistent", ORANGE);
p("uploads.ts:27: 50MB, candidate-videos.service.ts:12-13: 100MB/150MB. Fix: unify limits.");

h2("4.6 External API Calls");
sev("[CRITICAL] No timeout on PayPal/M-Pesa fetch calls", RED);
p("File: providers.ts:47,63,96,111,134,146 — Bare fetch, no AbortController. Node.js fetch has no default timeout. Slow provider → indefinite block → pool exhaustion.");
p("Fix: Add AbortController with 30s timeout to all external fetch calls.");
gap();
sev("[HIGH] No circuit breakers for external services", ORANGE);
p("No circuit breaker for Cloudinary, Resend, PayPal, M-Pesa. Downstream slowness cascades to all requests.");

h2("4.7 Background Processing");
sev("[CRITICAL] No queue infrastructure — everything synchronous", RED);
p("No BullMQ, Inngest, QStash, SQS. Video uploads (150MB), email sends, PDF parsing, account deletion all block request thread.");
gap();
sev("[HIGH] Email sending synchronous and inline", ORANGE);
p("notifications.service.ts:47 — Job application sends 2 emails before response returns. Resend latency degrades application submission.");

h2("4.8 Static Generation");
sev("[HIGH] No ISR or static generation for public pages", ORANGE);
p("Homepage, /hire search, /jobs listing all hit DB on every request. No export const revalidate, no generateStaticParams.");

doc.addPage(); y = 50;

// === DUPLICATION & CONCURRENCY ===
h1("5. Duplication Protection & Concurrency");

h2("5.1 Unique Constraints");
p("23 unique constraints identified across the schema. Strong protection on critical paths:");
bullet("users.clerk_user_id UNIQUE — prevents duplicate Clerk users");
bullet("users.email partial unique WHERE status='active' — allows reuse after soft-delete");
bullet("saved_candidates(employer_id, candidate_id) composite UNIQUE");
bullet("unlocked_contacts(employer_id, candidate_id) composite UNIQUE");
bullet("applications(candidate_id, job_id) composite UNIQUE — prevents duplicate applications");
bullet("payments.provider_ref UNIQUE — idempotency for provider callbacks");
bullet("entitlements.payment_id UNIQUE — one entitlement per payment");
gap();
sev("[MEDIUM] Missing UNIQUE on candidate_documents(candidate_profile_id, kind)", ORANGE);
p("Multiple photos/resumes per candidate can accumulate. Fix: Add partial unique index for kind='photo'.");
gap();
sev("[MEDIUM] Missing UNIQUE on screening_payments(candidate_id) WHERE status='paid'", ORANGE);
p("Candidate can pay screening fee multiple times. No hasPaid guard in initiate.");

h2("5.2 Idempotency");
p("Positive: Payment callbacks idempotent via provider_ref UNIQUE + WHERE status='pending' guards + ON CONFLICT (payment_id) DO NOTHING. Clerk webhook idempotent via clerk_webhook_events PK. Application dedup via UNIQUE(candidate_id, job_id). Verification decide uses WHERE status='pending'.");
gap();
sev("[MEDIUM] Photo upload leaves orphaned DB rows", ORANGE);
p("File: media-upload.service.ts:89-112 — Old photo's Cloudinary asset deleted but old DB row remains with stale cloudinary_public_id. Fix: Delete old DB row after Cloudinary deletion.");

h2("5.3 Race Conditions");
sev("[MEDIUM] Unlock flow: checkAlreadyUnlocked uses wrong connection", ORANGE);
p("File: entitlements.repository.ts:77-83 — Uses getPool() instead of tx. TOCTOU window outside transaction. Fix: Accept tx parameter.");
gap();
sev("[MEDIUM] insertUnlockedContact return value ignored", ORANGE);
p("File: entitlements.service.ts:59 — If INSERT conflicts (returns null), code still calls incrementUnlocksUsed. Could double-count. Fix: Check return value before incrementing.");
gap();
sev("[MEDIUM] nextReferenceSequence TOCTOU race", ORANGE);
p("File: applications.repository.ts:142-148 — Count-then-increment can produce duplicate references. No UNIQUE on application_reference. Fix: Use Postgres SEQUENCE.");
gap();
sev("[MEDIUM] Application review has TOCTOU", ORANGE);
p("File: applications.service.ts:91-111 — Status check outside tx, updateStatus inside tx without WHERE status='pending'. Fix: Add WHERE status='pending' to update.");

h2("5.4 Transaction Isolation & Row Locking");
p("withTransaction uses READ COMMITTED (Postgres default). No explicit isolation level set. FOR UPDATE used in 3 locations: entitlement unlock, publication payment settlement, registration payment settlement.");
gap();
sev("[HIGH] File store withLock is in-process only", ORANGE);
p("File: store.ts:33-46 — Single-process in-memory lock. Does NOT work across instances. M-Pesa webhook fallback (mpesa/route.ts:96) can reach this path in production.");
gap();
p("Positive: No optimistic concurrency control (all last-write-wins) — acceptable for single-user profile edits. Rate limiting atomic via INSERT ON CONFLICT. No distributed locks but DB unique constraints provide last line of defense.");

h2("5.5 Dual-Write Divergence");
sev("[MEDIUM] File store + Supabase dual-write without transaction", ORANGE);
p("File: actions.ts:757-771 — setCandidateSaved writes to file store then Supabase. Supabase errors swallowed. Data can diverge. Same pattern in persistCandidateToSupabase, persistEmployerToSupabase.");

doc.addPage(); y = 50;

// === RECURRING TASKS ===
h1("6. Recurring Tasks & Background Processing");

h2("6.1 Current State");
sev("[CRITICAL] ZERO recurring tasks, scheduled jobs, or background processing", RED);
p("No vercel.json with crons. No Supabase edge functions. No pg_cron extension. No BullMQ/Inngest/QStash. No worker process. No setInterval schedulers. No GitHub scheduled workflows.");
p("All processing is synchronous and inline within the request.");

h2("6.2 Missing Recurring Tasks");
sev("[CRITICAL] Stale profile cleanup + notification — FAQ falsely claims it exists", RED);
p("File: app/faq/page.tsx:15 states 'A scheduled backend check runs daily to identify and hide stale profiles, and affected candidates are notified.' This job does not exist. profile_status is never set to 'hidden-inactivity' in the DB. No notification is ever sent.");
p("Fix: Either implement the daily job (Vercel Cron + /api/cron/stale-profiles) or remove the false FAQ claim immediately.");
gap();
sev("[CRITICAL] Pending payment expiry / reconciliation", RED);
p("Files: publication-payments.service.ts:74-82, registration-payments.service.ts:65-73");
p("Abandoned checkouts create pending payment rows that permanently block users from retrying. findActivePendingByProfile checks for pending payments and blocks new attempts. No code expires old pending payments.");
p("Fix: Add cron job to expire pending payments older than 24 hours: UPDATE ... SET status='expired' WHERE status='pending' AND created_at < now() - interval '24 hours'.");
gap();
sev("[HIGH] Entitlement expiry marking", ORANGE);
p("Entitlements stay status='active' forever. Admin stats count expired entitlements as active. No code sets status to 'expired' or 'exhausted'.");
gap();
sev("[HIGH] Video upload background processing", ORANGE);
p("100-150MB synchronous uploads will hit Vercel function timeouts (60s Hobby, 300s Pro). No background upload path exists.");
gap();
sev("[MEDIUM] Notification pruning — table grows unbounded", ORANGE);
p("No delete/prune method in notifications.repository.ts. No retention policy.");
gap();
sev("[MEDIUM] Rate limit bucket pruning — table grows unbounded", ORANGE);
p("rate_limit_buckets table grows by one row per unique key forever. No cleanup.");
gap();
sev("[MEDIUM] Search event / profile view pruning", ORANGE);
p("Analytics tables grow unbounded. No retention or pruning.");
gap();
sev("[MEDIUM] Job posting deadline auto-close", ORANGE);
p("Expired jobs remain status='active' in DB. Deadline only checked at application time. Fix: Cron job to close expired postings.");
gap();
sev("[MEDIUM] Verification reminder / escalation", ORANGE);
p("Verifications can sit pending forever with no escalation or reminder.");
gap();
sev("[MEDIUM] Email send queue / retry", ORANGE);
p("No retry on email failure. Provider latency directly degrades writes.");

h2("6.3 Recommended Approach");
p("Per AGENTS.md (single-service Next.js on Vercel + Supabase, no Redis/Go):");
bullet("Vercel Cron — Add vercel.json with crons hitting /api/cron/* routes (protected by secret header)");
bullet("Supabase pg_cron — Enable extension, schedule SQL functions for pure-DB cleanup");
bullet("In-app deferred work — Write upload intent to pending_uploads table, cron polls and processes");

doc.addPage(); y = 50;

// === REMEDIATION PLAN ===
h1("7. Prioritized Remediation Plan");

h2("P0 — Fix Immediately (Critical)");
sev("1. Remove publication fee payment bypass", RED);
p("   actions.ts:1151-1165 → call publicationPaymentsService.initiate(), redirect to checkoutUrl");
gap();
sev("2. Add rate limiting to all ~50 unprotected API routes", RED);
p("   Add rateLimit() call to every mutating route handler");
gap();
sev("3. Add timeout to PayPal/M-Pesa fetch calls", RED);
p("   providers.ts → Add AbortController with 30s timeout to all external fetch");
gap();
sev("4. Fix message list query bug (returns empty when unreadOnly=false)", RED);
p("   messages.repository.ts:35-45 → Change WHERE clause to ($2 = false OR m.read = false)");
gap();
sev("5. Add profile_views(viewer_id) index", RED);
p("   CREATE INDEX profile_views_viewer_idx ON profile_views (viewer_id, viewer_role)");
gap();
sev("6. Correct FAQ false claim about stale profile cleanup", RED);
p("   app/faq/page.tsx:15 → Either implement the job or remove the claim");
gap();
sev("7. Add pending payment expiry mechanism", RED);
p("   Cron job to expire pending payments > 24 hours old");

h2("P1 — Fix Soon (High)");
bullet("Add Content-Security-Policy header in next.config.ts");
bullet("Add background queue for video uploads, email sends, PDF parsing");
bullet("Add caching (unstable_cache/ISR) for search, dashboard, public pages");
bullet("Add per-query statement_timeout in pool config");
bullet("Add circuit breakers for Cloudinary, Resend, PayPal, M-Pesa");
bullet("Fix notification dedup race (wrap in transaction or use ON CONFLICT)");
bullet("Add LIMIT/OFFSET to all 14 unbounded list endpoints");
bullet("Replace SELECT * with explicit columns (exclude search_tsv)");
bullet("Add user_roles(role) and entitlements(status) indexes");
bullet("Install pg_trgm for ILIKE trigram indexes");
bullet("Fix verifyCandidate N+1 (batch UPDATE)");
bullet("Stop leaking internal error messages to clients");
bullet("Add rate limiting to deleteAccount, saveProfile, postJob, applyToJobV2, parseResume");
bullet("Stream video uploads instead of buffering 150MB into memory");
bullet("Add Vercel Cron for stale profiles, entitlement expiry, notification pruning");

h2("P2 — Improve (Medium)");
bullet("Fail closed on DB outage for admin access");
bullet("Fix checkAlreadyUnlocked to use tx parameter");
bullet("Check insertUnlockedContact return value before incrementing");
bullet("Replace nextReferenceSequence with Postgres SEQUENCE");
bullet("Add UNIQUE constraints on candidate_documents, screening_payments");
bullet("Delete orphaned photo DB rows after Cloudinary deletion");
bullet("Fix dual-write divergence (wrap file store + Supabase in transaction or remove file store)");
bullet("Add NOT NULL and CHECK constraints (currency, years, size_bytes)");
bullet("Write down function for migration 000017");
bullet("Create RLS policies or document that RLS is intentionally policy-less");
bullet("Add SSL certificate verification (rejectUnauthorized: true)");
bullet("Make pool max configurable via env var");
bullet("Unify video size limits between uploads.ts and candidate-videos.service.ts");

h2("P3 — Nice to Have (Low)");
bullet("Add Origin/Referer CSRF check on API routes");
bullet("Remove deprecated X-XSS-Protection header");
bullet("Add optimistic concurrency control for admin edits");
bullet("Add transaction retry logic for serialization failures");
bullet("Clean up redundant indexes (10 instances)");
bullet("Add email format CHECK constraints");
bullet("Consider Postgres enum types for status columns");

gap(20);
doc.moveTo(50, y).lineTo(50 + W, y).strokeColor("#1a1a2e").lineWidth(1).stroke();
y += 10;
p("End of Report — Generated by CodeArts Agent (GLM-5.2)", { color: "#555" });
p(`Total findings: 105 (10 Critical, 21 High, 46 Medium, 28 Low)`, { color: "#555" });

doc.end();