<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
## Project Conventions

### Architecture
- **Single-service Next.js app** — no Go backend, no Redis, no MongoDB. Supabase PostgreSQL + Supabase Storage are the only persistence layers.
- **Clerk authentication** is preserved and authoritative. Never weaken auth, bypass admin authorization, or mock auth responses.
- **Server components must not HTTP-fetch from themselves** — call the service layer directly. Self-referential fetch deadlocks in Node.js.
- **File store** (`lib/marketplace/store.ts`) is a dev-fallback only. Production paths (`lib/server/`, `app/api/`) must not call `store.load`/`store.persist` directly — enforced by `tests/dfx/no-full-store-ops.test.ts`.

### TypeScript
- **No `any` types** — all TypeScript strict. Use discriminated unions or `unknown` with type guards.
- **`getViewer` / `getOptionalViewer`** return discriminated unions — handle both branches explicitly.
- **`resolveAdminStatus`** is the unified admin detection path. `isAdmin` is a UI hint only; `requireAdmin` is authoritative.

### Database
- **Snake_case** for tables and SQL identifiers (`audit_log`, `verifications`).
- **Migrations are manual** — run via `npm run db:migrate` with `DATABASE_URL` set. Goose/node-pg-migrate does not auto-rollback.
- **`DATABASE_URL` must use the Supabase session pooler** (IPv4, `*.pooler.supabase.com`), not the direct host (IPv6-only).
- **Parameterized queries only** — no string concatenation in SQL. Enforced by `tests/dfx/parameterized-queries.test.ts`.

### Storage
- **Supabase Storage** for all file uploads. Buckets: `candidate-photos` (public-read), `resumes`/`certificates`/`videos` (private, signed URL), `national-ids` (admin-only).
- **No writes to `process.cwd()`** — read-only on Vercel. Use `/tmp` only for ephemeral dev fallback.
- **Image optimization** is enabled — `next.config.ts` has `images.remotePatterns` for Supabase. Do NOT set `images.unoptimized: true`. Enforced by `tests/dfx/image-optimization.test.ts`.

### Frontend
- **CSS Modules** — no Tailwind. Class names are hashed in prod; do not use attribute selectors like `:global([class*="value"])` (breaks in prod). Use CSS custom properties with fallbacks.
- **`CandidateCard` is wrapped in `React.memo`** — export is `CandidateCard = memo(CandidateCardBase)`. Use the memoized export.
- **Next.js 16 `useActionState` bypasses `onSubmit`** — use `useTransition` + `type="button" onClick` submit instead of form `action` when you need pre-submit validation.
- **No `@tanstack/react-query`** — removed. Enforced by `tests/dfx/code-splitting.test.ts`. If a caching layer is needed, evaluate SWR.

### Server Actions & API Routes
- **Rate limiting** on all mutating server actions (signIn, register, beginPayment, sendContact, sendTestimony, sendMessage). Via Supabase Postgres, not Redis.
- **`safeParseJson`** for all JSON parsing — no silent `catch{}`. Log warnings on parse failure.
- **Server-side absolute URLs** via `serverBaseUrl`/`serverApiUrl` — no relative fetches in server code. Enforced by `tests/dfx/no-relative-fetch.test.ts`.

### Environment Variables
- **Descriptive names with underscores** (`LMSTUDIO_BASE_URL`, `SUPABASE_DATABASE_URL`).
- **Loaded from `.env.local`** at the repo root.
- **`SESSION_SECRET` fail-fast** in production without Clerk. Enforced by `tests/dfx/session-secret.test.ts`.

### Verification (run before declaring a task complete)
```bash
npx tsc --noEmit          # always
npm run lint              # always
npm run test              # for repo/service changes
npm run build             # for route changes
```

### Git
- **Push to the existing `master` branch** — never create new branches.
- **Origin:** https://github.com/Kibe1993/talent_link.git

### Production Readiness
- See `docs/PRODUCTION_READINESS.md` for the full checklist, manual steps, env vars, and migrations.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
