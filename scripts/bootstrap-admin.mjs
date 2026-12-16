import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { createRequire } from "node:module";

const env = { ...process.env };

for (const candidate of [resolve(".env"), resolve(".env.local")]) {
  if (!existsSync(candidate)) continue;
  for (const line of readFileSync(candidate, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([^#=]+)\s*=\s*(.*)$/);
    if (!match) continue;
    const key = match[1].trim();
    const value = match[2].trim().replace(/^["']|["']$/g, "");
    if (key && !env[key]) env[key] = value;
  }
}

if (!env.DATABASE_URL) {
  console.error("DATABASE_URL not found in .env, .env.local, or environment.");
  process.exit(1);
}

const args = process.argv.slice(2);
let clerkUserId = "";
let email = "";

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--clerk-user-id" && args[i + 1]) clerkUserId = args[++i];
  else if (args[i] === "--email" && args[i + 1]) email = args[++i];
}

if (!clerkUserId) {
  console.error("Usage: node scripts/bootstrap-admin.mjs --clerk-user-id <id> [--email <email>]");
  console.error("Example: node scripts/bootstrap-admin.mjs --clerk-user-id user_3Mjx6dCocXb73hL2LjWTkBUAoWx --email admin@example.com");
  process.exit(1);
}

const requireFromWeb = createRequire(resolve("./package.json"));
const { Client } = requireFromWeb("pg");

function resolveSslConfig() {
  const certPath = (env.DB_SSL_ROOT_CERT ?? "").trim();
  if (!certPath) return { rejectUnauthorized: true };
  if (!existsSync(certPath)) {
    console.error(`DB_SSL_ROOT_CERT points to a file that could not be found: ${certPath}.`);
    process.exit(1);
  }
  const ca = readFileSync(certPath, "utf8");
  if (!/-----BEGIN CERTIFICATE-----/.test(ca)) {
    console.error(`DB_SSL_ROOT_CERT file is not a valid PEM certificate: ${certPath}.`);
    process.exit(1);
  }
  return { rejectUnauthorized: true, ca };
}

async function main() {
  const ssl = resolveSslConfig();
  let cleaned = env.DATABASE_URL;
  try {
    const parsed = new URL(env.DATABASE_URL);
    parsed.searchParams.delete("sslmode");
    cleaned = parsed.toString();
  } catch {
    cleaned = env.DATABASE_URL;
  }
  const client = new Client({ connectionString: cleaned, ssl });
  await client.connect();

  try {
    const userResult = await client.query(
      `INSERT INTO users (clerk_user_id, email)
       VALUES ($1, $2)
       ON CONFLICT (clerk_user_id) DO UPDATE
       SET email = EXCLUDED.email, updated_at = now()
       RETURNING id, clerk_user_id, email, status`,
      [clerkUserId, email || null],
    );

    const user = userResult.rows[0];
    console.log(`User synced: id=${user.id} clerk_user_id=${user.clerk_user_id} email=${user.email ?? "(none)"} status=${user.status}`);

    const roleResult = await client.query(
      `INSERT INTO user_roles (user_id, role)
       VALUES ($1, 'admin')
       ON CONFLICT (user_id, role) DO NOTHING
       RETURNING id`,
      [user.id],
    );

    if (roleResult.rows.length > 0) {
      console.log(`Admin role granted to ${clerkUserId}.`);
    } else {
      console.log(`Admin role already exists for ${clerkUserId}.`);
    }

    const rolesResult = await client.query(
      `SELECT role FROM user_roles WHERE user_id = $1 ORDER BY role`,
      [user.id],
    );
    console.log(`Current roles: ${rolesResult.rows.map((r) => r.role).join(", ") || "(none)"}`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Bootstrap failed:", err.message);
  process.exit(1);
});