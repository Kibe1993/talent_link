# Environment Variables

## Required

| Variable | Description |
|---|---|
| `DATABASE_URL` | Supabase PostgreSQL connection string. Must use the session pooler host (`*.pooler.supabase.com`, IPv4), `postgres`/`postgresql` scheme, and `sslmode=require` for non-localhost. |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key (browser-safe). |
| `CLERK_SECRET_KEY` | Clerk backend secret key (server-only). |
| `CLERK_WEBHOOK_SECRET` | Svix webhook signing secret for Clerk event verification. |
| `MPESA_WEBHOOK_SECRET` | Bearer token shared with Safaricom's M-Pesa callback URL. Verified on every incoming STK Push callback to prevent payment bypass. |
| `WEB_ORIGIN` | Comma-separated allowlist of origins permitted by CORS (e.g., `https://talentlink-six.vercel.app`). |

## Optional

| Variable | Description |
|---|---|
| `UPSTASH_REDIS_REST_URL` | Upstash Redis REST URL for distributed rate limiting. Falls back to in-memory limiter when absent (dev only). |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST token. |
| `CLERK_JWKS_URL` | Clerk JWKS URL for JWT verification override. |
| `CLERK_ISSUER` | Clerk JWT issuer claim. |
| `CLERK_AUTHORIZED_PARTIES` | Comma-separated authorized parties for JWT `azp` claim validation. |
| `DB_SSL_ROOT_CERT` | Absolute filesystem path to the Supabase root CA certificate (PEM-encoded) for TLS-verified pooler connections. Required when `DATABASE_URL` points to a Supabase pooler that presents a non-publicly-trusted chain (e.g., `aws-1-eu-west-1.pooler.supabase.com`). Unset → uses the runtime public trust store. Server-side only. |

## `DB_SSL_ROOT_CERT` — Supabase root CA certificate

### When it is required

Set `DB_SSL_ROOT_CERT` when `DATABASE_URL` targets a Supabase session pooler (`*.pooler.supabase.com`) whose TLS certificate chain is rooted in Supabase's own CA rather than a publicly-trusted CA. Symptom: connections fail with `SELF_SIGNED_CERT_IN_CHAIN` while `rejectUnauthorized: true` is enforced. When unset, the pool keeps `rejectUnauthorized: true` and relies on the runtime's public trust store (works for publicly-trusted chains).

### Obtaining the official Supabase root CA

1. Open the Supabase dashboard and select your project.
2. Navigate to **Settings** (gear icon) → **Database**.
3. In the **Connection string** section, find the **SSL certificate** download link.
4. Download the PEM file and save it as `supabase-prod-roots.pem` (any `.pem`/`.crt`/`.cer` name is fine — all are gitignored).

Never hardcode a URL to the certificate; always download from the dashboard so the file matches your project's region and CA rotation.

### Windows local development

1. Place the PEM in a server-only location, e.g. `C:\Users\<user>\Desktop\HRAssistant\certs\supabase-prod-roots.pem`.
2. In `.env.local`, set `DB_SSL_ROOT_CERT=C:\Users\<user>\Desktop\HRAssistant\certs\supabase-prod-roots.pem` (use the absolute path; forward slashes also work).
3. Confirm `.gitignore` covers it (`*.pem`, `*.crt`, `*.cer` — all present).
4. Restart `npm run dev`.

### Production configuration

Set `DB_SSL_ROOT_CERT` in the Vercel project environment variables to the absolute path where the PEM is deployed. **Limitation:** Vercel serverless has no persistent filesystem — the filesystem-path approach resolves local development and server-based production. If Vercel serverless is the production target, a base64 env-var alternative (`DB_SSL_ROOT_CERT_PEM`) is a follow-up; do not assume the filesystem path works on Vercel serverless without verification.

### Verifying strict certificate validation

1. Set `DB_SSL_ROOT_CERT` in `.env.local`.
2. Run `npx tsc --noEmit && npm run lint && npm run test` — all green.
3. Run the real connection probe (see `tasks.md` T008):
   ```bash
   node --env-file=.env.local --input-type=module -e '
     import pg from "pg";
     import { readFileSync } from "node:fs";
     const ca = readFileSync(process.env.DB_SSL_ROOT_CERT, "utf8");
     const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { ca, rejectUnauthorized: true } });
     const res = await pool.query("SELECT 1 as ok");
     console.log("TLS-verified connection succeeded:", res.rows[0]);
     await pool.end();
   '
   ```
   Expected: `TLS-verified connection succeeded: { ok: 1 }`.
4. Confirm `rejectUnauthorized: true` is never overridden and `NODE_TLS_REJECT_UNAUTHORIZED` is **not** set (it would bypass all TLS verification).
