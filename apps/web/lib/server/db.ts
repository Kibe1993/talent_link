import { neon } from "@neondatabase/serverless";

export type QueryResult<T = Record<string, unknown>> = T[];

export interface TransactionClient {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
}

export interface DatabasePool {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
  transaction<T>(callback: (tx: TransactionClient) => Promise<T>): Promise<T>;
  ping(): Promise<boolean>;
}

interface NeonSqlCallable {
  (text: string, params?: unknown[]): Promise<unknown[]>;
}

interface NeonSqlWithTransaction extends NeonSqlCallable {
  transaction<T>(fn: (tx: NeonSqlCallable) => Promise<T>): Promise<T>;
}

class NeonDatabasePool implements DatabasePool {
  private readonly sql: NeonSqlWithTransaction;

  constructor(connectionString: string) {
    this.sql = neon(connectionString) as unknown as NeonSqlWithTransaction;
  }

  async query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>> {
    const rows = await this.sql(text, params ?? []);
    return rows as QueryResult<T>;
  }

  async transaction<T>(callback: (tx: TransactionClient) => Promise<T>): Promise<T> {
    return this.sql.transaction(async (txSql: NeonSqlCallable) => {
      const tx: TransactionClient = {
        async query<Tx = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<Tx>> {
          const rows = await txSql(text, params ?? []);
          return rows as QueryResult<Tx>;
        },
      };
      return callback(tx);
    });
  }

  async ping(): Promise<boolean> {
    try {
      await this.sql("SELECT 1");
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
  if (host.includes("-pooler")) {
    throw new Error("Use the direct Neon host, not the pooled host that contains -pooler");
  }
  const isLocal = host === "localhost" || host === "127.0.0.1" || host === "::1";
  if (!isLocal) {
    const sslmode = parsed.searchParams.get("sslmode");
    if (!["require", "verify-ca", "verify-full"].includes(sslmode ?? "")) {
      throw new Error("A remote database must set sslmode=require");
    }
  }
}

let pool: DatabasePool | null = null;

export function getPool(): DatabasePool {
  if (pool) return pool;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is required");
  }
  validateDatabaseUrl(url);
  pool = new NeonDatabasePool(url);
  return pool;
}

export async function withTransaction<T>(callback: (tx: TransactionClient) => Promise<T>): Promise<T> {
  return getPool().transaction(callback);
}

export async function pingDatabase(): Promise<boolean> {
  return getPool().ping();
}