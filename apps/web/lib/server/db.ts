import pg from "pg";
import { DomainError } from "./errors";

export type QueryResult<T = Record<string, unknown>> = T[];

export interface TransactionClient {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
}

export interface DatabasePool {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
  transaction<T>(callback: (tx: TransactionClient) => Promise<T>): Promise<T>;
  ping(): Promise<boolean>;
}

class SupabaseTransactionClient implements TransactionClient {
  private readonly client: pg.PoolClient;

  constructor(client: pg.PoolClient) {
    this.client = client;
  }

  async query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>> {
    const result = await this.client.query(text, params ?? []);
    return result.rows as QueryResult<T>;
  }
}

class SupabaseDatabasePool implements DatabasePool {
  private readonly pgPool: pg.Pool;

  constructor(connectionString: string) {
    let cleaned = connectionString;
    try {
      const parsed = new URL(connectionString);
      parsed.searchParams.delete("sslmode");
      cleaned = parsed.toString();
    } catch {
      cleaned = connectionString;
    }
    this.pgPool = new pg.Pool({
      connectionString: cleaned,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: getDbProbeTimeoutMs(),
      ssl: { rejectUnauthorized: false },
    });
  }

  async query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>> {
    const result = await this.pgPool.query(text, params ?? []);
    return result.rows as QueryResult<T>;
  }

  async transaction<T>(callback: (tx: TransactionClient) => Promise<T>): Promise<T> {
    const client = await this.pgPool.connect();
    try {
      await client.query("BEGIN");
      const tx = new SupabaseTransactionClient(client);
      const result = await callback(tx);
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  async ping(): Promise<boolean> {
    try {
      await this.pgPool.query("SELECT 1");
      return true;
    } catch {
      return false;
    }
  }
}

export function validateDatabaseUrl(raw: string): void {
  const parsed = new URL(raw);
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error("DATABASE_URL scheme must be postgres or postgresql");
  }
  const host = parsed.hostname;
  if (!host) {
    throw new Error("DATABASE_URL host is required");
  }
  const isLocal = host === "localhost" || host === "127.0.0.1" || host === "::1";
  if (!isLocal) {
    const sslmode = parsed.searchParams.get("sslmode");
    if (!["require", "verify-ca", "verify-full"].includes(sslmode ?? "")) {
      throw new Error("A remote database must set sslmode=require");
    }
  }
}

export type FailureCategory =
  | "env_missing"
  | "env_malformed"
  | "network_unreachable"
  | "sql_error"
  | "timeout";

const FAILURE_CATEGORIES: ReadonlySet<FailureCategory> = new Set<FailureCategory>([
  "env_missing",
  "env_malformed",
  "network_unreachable",
  "sql_error",
  "timeout",
]);

const PG_NETWORK_CODES: ReadonlySet<string> = new Set<string>([
  "ECONNREFUSED",
  "ENOTFOUND",
  "ENOENT",
  "ENODATA",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "EAI_AGAIN",
  "ECONNRESET",
  "EPIPE",
]);

function pgErrorCode(err: unknown): string | undefined {
  if (err !== null && typeof err === "object" && "code" in err) {
    const code = (err as { code: unknown }).code;
    if (typeof code === "string") return code;
  }
  return undefined;
}

export function classifyDbError(err: unknown): FailureCategory {
  if (err !== null && typeof err === "object" && "failureCategory" in err) {
    const candidate = (err as { failureCategory: unknown }).failureCategory;
    if (typeof candidate === "string" && FAILURE_CATEGORIES.has(candidate as FailureCategory)) {
      return candidate as FailureCategory;
    }
  }
  if (err instanceof TypeError) return "network_unreachable";
  if (err instanceof Error && err.message.includes("fetch failed")) return "network_unreachable";
  const code = pgErrorCode(err);
  if (code !== undefined && PG_NETWORK_CODES.has(code)) return "network_unreachable";
  if (code === "57014" || (err instanceof Error && err.message.includes("query_read_timeout"))) {
    return "timeout";
  }
  return "sql_error";
}

export function operatorHintFor(category: FailureCategory): string {
  switch (category) {
    case "env_missing":
      return "SUPABASE_DATABASE_URL is not loaded; verify apps/web/.env.local and restart the server.";
    case "env_malformed":
      return "SUPABASE_DATABASE_URL failed validation; expect postgres scheme and sslmode=require for remote hosts.";
    case "network_unreachable":
      return "Supabase Postgres unreachable; check network/DNS/VPN, the project region, and the SUPABASE_DATABASE_URL host.";
    case "timeout":
      return "Database probe timed out; check Supabase latency or increase DB_PROBE_TIMEOUT_MS.";
    case "sql_error":
      return "Database rejected the probe; check Supabase project status, schema, and credentials.";
  }
}

export function getDbProbeTimeoutMs(): number {
  const raw = process.env.DB_PROBE_TIMEOUT_MS;
  if (raw === undefined || raw === null || raw === "") return 5000;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 5000;
  return parsed;
}

function categorizedDbError(failureCategory: FailureCategory): DomainError {
  const err = new DomainError(
    "database_unavailable",
    503,
    "Database unavailable",
    "The database could not be reached.",
  );
  Object.defineProperty(err, "failureCategory", {
    value: failureCategory,
    enumerable: false,
    writable: false,
    configurable: false,
  });
  return err;
}

let pool: DatabasePool | null = null;

export async function getPool(): Promise<DatabasePool> {
  if (pool) return pool;

  const url = (process.env.SUPABASE_DATABASE_URL ?? "").trim();
  if (!url) {
    throw categorizedDbError("env_missing");
  }

  try {
    validateDatabaseUrl(url);
  } catch {
    throw categorizedDbError("env_malformed");
  }

  const candidate = new SupabaseDatabasePool(url);
  const timeoutMs = getDbProbeTimeoutMs();

  let probeResult: "ok" | FailureCategory;
  try {
    await Promise.race([
      candidate.query("SELECT 1"),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("DB_PROBE_TIMEOUT")), timeoutMs),
      ),
    ]);
    probeResult = "ok";
  } catch (err) {
    if (err instanceof Error && err.message === "DB_PROBE_TIMEOUT") {
      probeResult = "timeout";
    } else if (err instanceof TypeError || (err instanceof Error && err.message.includes("fetch failed"))) {
      probeResult = "network_unreachable";
    } else {
      const code = pgErrorCode(err);
      if (code !== undefined && PG_NETWORK_CODES.has(code)) {
        probeResult = "network_unreachable";
      } else if (code === "57014" || (err instanceof Error && err.message.includes("query_read_timeout"))) {
        probeResult = "timeout";
      } else {
        probeResult = "sql_error";
      }
    }
  }

  if (probeResult !== "ok") {
    throw categorizedDbError(probeResult);
  }

  pool = candidate;
  return pool;
}

export async function withTransaction<T>(callback: (tx: TransactionClient) => Promise<T>): Promise<T> {
  return (await getPool()).transaction(callback);
}

export async function pingDatabase(): Promise<boolean> {
  return (await getPool()).ping();
}

export function __resetPool(): void {
  pool = null;
}