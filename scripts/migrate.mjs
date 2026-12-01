import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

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
const command = args.length > 0 ? args : ["up"];

const result = spawnSync(
  "go",
  [
    "run",
    "-C",
    "apps/api",
    "github.com/pressly/goose/v3/cmd/goose@v3.26.0",
    "-dir",
    "migrations",
    "postgres",
    env.DATABASE_URL,
    ...command,
  ],
  { stdio: "inherit", env },
);

process.exit(result.status ?? 1);