import pg from "pg";
import { promises as fsPromises } from "node:fs";
import { DomainError } from "./errors";
import { log } from "./logger";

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

export type PgSslConfig =
  | { rejectUnauthorized: true; ca: string }
  | { rejectUnauthorized: true };

export async function loadRootCert(path: string): Promise<string> {
  let contents: string;
  try {
    contents = await fsPromises.readFile(path, "utf8");
  } catch (err) {
    const code = pgErrorCode(err);
    const hint =
      code === "ENOENT"
        ? `DB_SSL_ROOT_CERT points to a file that could not be found: ${path}. Obtain the Supabase root CA from the Supabase dashboard → Settings → Database → SSL certificate.`
        : code === "EACCES"
          ? `DB_SSL_ROOT_CERT file could not be read (permission denied): ${path}. Check file permissions.`
          : `DB_SSL_ROOT_CERT file could not be read: ${path}. Reason: ${code ?? "unknown"}.`;
    throw categorizedDbError("env_malformed", err, hint);
  }
  if (!contents.includes("-----BEGIN CERTIFICATE-----")) {
    throw categorizedDbError(
      "env_malformed",
      undefined,
      `DB_SSL_ROOT_CERT file is not a valid PEM certificate: ${path}. Ensure the file is PEM-encoded.`,
    );
  }
  return contents;
}

export async function resolveSslConfig(): Promise<PgSslConfig> {
  const path = (process.env.DB_SSL_ROOT_CERT ?? "").trim();
  if (!path) return { rejectUnauthorized: true };
  const ca = await loadRootCert(path);
  return { rejectUnauthorized: true, ca };
}

export function detectSslConflict(url: string, rootCertEnv: string | undefined): void {
  if (!rootCertEnv) return;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return;
  }
  if (parsed.searchParams.has("sslrootcert")) {
    throw categorizedDbError(
      "env_malformed",
      undefined,
      "Conflicting certificate sources: DATABASE_URL contains sslrootcert and DB_SSL_ROOT_CERT is also set. Remove one.",
    );
  }
  const sslmode = parsed.searchParams.get("sslmode");
  if (sslmode !== null && ["disable", "allow", "prefer", "no-verify"].includes(sslmode)) {
    throw categorizedDbError(
      "env_malformed",
      undefined,
      `DATABASE_URL sslmode=${sslmode} conflicts with strict TLS verification (DB_SSL_ROOT_CERT is set). Use sslmode=require or remove DB_SSL_ROOT_CERT.`,
    );
  }
}

class SupabaseDatabasePool implements DatabasePool {
  private readonly pgPool: pg.Pool;

  private constructor(pgPool: pg.Pool) {
    this.pgPool = pgPool;
  }

  static async create(connectionString: string): Promise<SupabaseDatabasePool> {
    detectSslConflict(connectionString, process.env.DB_SSL_ROOT_CERT);
    let cleaned = connectionString;
    try {
      const parsed = new URL(connectionString);
      parsed.searchParams.delete("sslmode");
      cleaned = parsed.toString();
    } catch {
      cleaned = connectionString;
    }
    const ssl = await resolveSslConfig();
    const pgPool = new pg.Pool({
      connectionString: cleaned,
      max: parseInt(process.env.DB_POOL_MAX ?? "15", 10),
      idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT_MS ?? "30000", 10),
      connectionTimeoutMillis: getDbProbeTimeoutMs(),
      statement_timeout: parseInt(process.env.DB_STATEMENT_TIMEOUT_MS ?? "30000", 10),
      ssl,
    });
    return new SupabaseDatabasePool(pgPool);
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
      try {
        await client.query("ROLLBACK");
      } catch {
        // ROLLBACK failed — connection may be broken; release it anyway.
      }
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
  | "timeout"
  | "tls_error";

const FAILURE_CATEGORIES: ReadonlySet<FailureCategory> = new Set<FailureCategory>([
  "env_missing",
  "env_malformed",
  "network_unreachable",
  "sql_error",
  "timeout",
  "tls_error",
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

const TLS_ERROR_CODES: ReadonlySet<string> = new Set<string>([
  "SELF_SIGNED_CERT_IN_CHAIN",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "CERT_HAS_EXPIRED",
  "CERT_NOT_YET_VALID",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
]);

function isTlsErrorCode(code: string): boolean {
  return TLS_ERROR_CODES.has(code) || code.startsWith("CERT_") || code.startsWith("ERR_TLS_");
}

function isTlsErrorMessage(message: string): boolean {
  return /self[- ]signed/i.test(message) || /certificate chain/i.test(message);
}

export function pgErrorCode(err: unknown): string | undefined {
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
  if (code !== undefined && isTlsErrorCode(code)) return "tls_error";
  if (err instanceof Error && isTlsErrorMessage(err.message)) return "tls_error";
  if (code === "57014" || (err instanceof Error && err.message.includes("query_read_timeout"))) {
    return "timeout";
  }
  return "sql_error";
}

export function operatorHintFor(category: FailureCategory): string {
  switch (category) {
    case "env_missing":
      return "DATABASE_URL is not loaded; verify .env.local and restart the server.";
    case "env_malformed":
      return "DATABASE_URL failed validation; expect postgres scheme and sslmode=require for remote hosts.";
    case "network_unreachable":
      return "Database unreachable; check network/DNS/VPN, the project region, and the DATABASE_URL host.";
    case "timeout":
      return "Database probe timed out; check Supabase latency or increase DB_PROBE_TIMEOUT_MS.";
    case "sql_error":
      return "Database rejected the probe; check Supabase project status, schema, and credentials.";
    case "tls_error":
      return "TLS certificate verification failed; set DB_SSL_ROOT_CERT to the Supabase root CA PEM (Supabase dashboard → Settings → Database → SSL certificate).";
  }
}

export function getDbProbeTimeoutMs(): number {
  const raw = process.env.DB_PROBE_TIMEOUT_MS;
  if (raw === undefined || raw === null || raw === "") return 10000;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 5000;
  return parsed;
}

export function categorizedDbError(
  failureCategory: FailureCategory,
  originalError?: unknown,
  actionableMessage?: string,
): DomainError {
  const err = new DomainError(
    "database_unavailable",
    503,
    "Database unavailable",
    actionableMessage ?? "The database could not be reached.",
  );
  Object.defineProperty(err, "failureCategory", {
    value: failureCategory,
    enumerable: false,
    writable: false,
    configurable: false,
  });
  const causeCode = pgErrorCode(originalError);
  if (causeCode !== undefined) {
    Object.defineProperty(err, "causeCode", {
      value: causeCode,
      enumerable: false,
      writable: false,
      configurable: false,
    });
  }
  if (originalError !== undefined) {
    Object.defineProperty(err, "cause", {
      value: originalError,
      enumerable: false,
      writable: false,
      configurable: false,
    });
  }
  const diagnostic =
    causeCode !== undefined
      ? `pg error code ${causeCode} classified as ${failureCategory}`
      : `uncoded error classified as ${failureCategory}`;
  Object.defineProperty(err, "diagnostic", {
    value: diagnostic,
    enumerable: false,
    writable: false,
    configurable: false,
  });
  const logEvent =
    failureCategory === "tls_error"
      ? "db.tls.cert_verification_failed"
      : failureCategory === "env_malformed" && (actionableMessage ?? "").includes("DB_SSL_ROOT_CERT")
        ? "db.tls.ca_load_failed"
        : "db.connection.failed";
  if (originalError !== undefined) {
    log.error(logEvent, {
      failureCategory,
      code: causeCode,
      diagnostic,
      diagnosticMessage: actionableMessage,
    });
  }
  return err;
}

let pool: DatabasePool | null = null;

export async function getPool(): Promise<DatabasePool> {
  if (pool) return pool;

  const url = (process.env.DATABASE_URL ?? process.env.SUPABASE_DATABASE_URL ?? "").trim();
  if (!url) {
    throw categorizedDbError("env_missing");
  }

  try {
    validateDatabaseUrl(url);
  } catch {
    throw categorizedDbError("env_malformed");
  }

  const candidate = await SupabaseDatabasePool.create(url);
  const timeoutMs = getDbProbeTimeoutMs();

  let probeResult: "ok" | FailureCategory;
  let probeError: unknown;
  try {
    await Promise.race([
      candidate.query("SELECT 1"),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("DB_PROBE_TIMEOUT")), timeoutMs),
      ),
    ]);
    probeResult = "ok";
  } catch (err) {
    probeError = err;
    if (err instanceof Error && err.message === "DB_PROBE_TIMEOUT") {
      probeResult = "timeout";
    } else {
      probeResult = classifyDbError(err);
    }
  }

  if (probeResult !== "ok") {
    throw categorizedDbError(probeResult, probeError);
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