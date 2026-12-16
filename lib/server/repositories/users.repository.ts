import { getPool, pgErrorCode, type TransactionClient, type QueryResult } from "../db";
import { DomainError, ErrEmailConflict, ErrDatabaseUnavailable } from "../errors";
import { log } from "../logger";

export interface UserRow {
  id: string;
  clerk_user_id: string;
  email: string | null;
  status: string;
  created_at: Date;
  updated_at: Date;
}

export interface AdminUserRow {
  id: string;
  clerk_user_id: string;
  email: string | null;
  created_at: Date;
}

export interface UserListRow {
  id: string;
  clerk_user_id: string;
  email: string | null;
  status: string;
  roles: string[];
  created_at: Date;
}

async function query<T>(tx: TransactionClient | null, text: string, params: unknown[]): Promise<QueryResult<T>> {
  if (tx) return tx.query<T>(text, params);
  return (await getPool()).query<T>(text, params);
}

export const usersRepository = {
  async findById(id: string): Promise<UserRow | null> {
    const rows = await (await getPool()).query<UserRow>(`SELECT * FROM users WHERE id = $1`, [id]);
    return rows[0] ?? null;
  },

  async findByClerkId(clerkUserId: string): Promise<UserRow | null> {
    const rows = await (await getPool()).query<UserRow>(
      `SELECT * FROM users WHERE clerk_user_id = $1`,
      [clerkUserId],
    );
    return rows[0] ?? null;
  },

  async findByEmail(email: string): Promise<UserRow | null> {
    const rows = await (await getPool()).query<UserRow>(
      `SELECT * FROM users WHERE email = $1 ORDER BY created_at`,
      [email],
    );
    return rows[0] ?? null;
  },

  async clearEmail(tx: TransactionClient | null, id: string): Promise<void> {
    await query(
      tx,
      `UPDATE users SET email = NULL, updated_at = now() WHERE id = $1`,
      [id],
    );
  },

  async upsertFromWebhook(tx: TransactionClient | null, clerkUserId: string, email: string | null): Promise<UserRow> {
    try {
      const rows = await query<UserRow>(
        tx,
        `INSERT INTO users (clerk_user_id, email)
         VALUES ($1, $2)
         ON CONFLICT (clerk_user_id) DO UPDATE
         SET
              email = CASE
                  WHEN users.status = 'deleted' THEN users.email
                  ELSE COALESCE(EXCLUDED.email, users.email)
              END,
              updated_at = CASE
                  WHEN users.status = 'deleted' THEN users.updated_at
                  ELSE now()
              END
         RETURNING id, clerk_user_id, email, status, created_at, updated_at`,
        [clerkUserId, email],
      );
      return rows[0];
    } catch (err) {
      if (pgErrorCode(err) === "23505") {
        log.warn("upsert.email_conflict", { clerkUserId });
        throw ErrEmailConflict;
      }
      if (err instanceof DomainError && err.code === "database_unavailable") throw err;
      log.error("upsert.db_error", { clerkUserId, err: err instanceof Error ? err.message : String(err) });
      throw ErrDatabaseUnavailable;
    }
  },

  async updateStatus(tx: TransactionClient | null, id: string, status: string): Promise<UserRow> {
    const rows = await query<UserRow>(
      tx,
      `UPDATE users SET status = $2,
          email = CASE WHEN $2 = 'deleted' THEN NULL ELSE users.email END,
          updated_at = now() WHERE id = $1
       RETURNING id, clerk_user_id, email, status, created_at, updated_at`,
      [id, status],
    );
    return rows[0];
  },

  async markDeleted(clerkUserId: string): Promise<void> {
    await (await getPool()).query(
      `UPDATE users SET status = 'deleted', email = NULL, updated_at = now()
       WHERE clerk_user_id = $1 AND status <> 'deleted'`,
      [clerkUserId],
    );
  },

  async listAdminUsers(limit = 50, offset = 0): Promise<AdminUserRow[]> {
    return (await getPool()).query<AdminUserRow>(
      `SELECT u.id, u.clerk_user_id, u.email, u.created_at
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       WHERE ur.role = 'admin'
       ORDER BY u.created_at LIMIT $1 OFFSET $2`,
      [limit, offset],
    );
  },

  async listForAdmin(search: string, role: string, status: string, limit: number, offset: number): Promise<UserListRow[]> {
    return (await getPool()).query<UserListRow>(
      `SELECT u.id, u.clerk_user_id, u.email, u.status, u.created_at,
              COALESCE((
                SELECT array_agg(ur.role ORDER BY ur.role)::text[]
                FROM user_roles ur
                WHERE ur.user_id = u.id
              ), ARRAY[]::text[]) AS roles
       FROM users u
       WHERE ($1::text = '' OR u.email ILIKE '%' || $1 || '%' OR u.clerk_user_id ILIKE '%' || $1 || '%')
         AND ($2::text = '' OR EXISTS (SELECT 1 FROM user_roles ur2 WHERE ur2.user_id = u.id AND ur2.role = $2))
         AND ($3::text = '' OR u.status = $3)
       ORDER BY u.created_at ASC
       LIMIT $4 OFFSET $5`,
      [search, role, status, limit, offset],
    );
  },

  async countForAdmin(search: string, role: string, status: string): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*)::bigint
       FROM users u
       WHERE ($1::text = '' OR u.email ILIKE '%' || $1 || '%' OR u.clerk_user_id ILIKE '%' || $1 || '%')
         AND ($2::text = '' OR EXISTS (SELECT 1 FROM user_roles ur2 WHERE ur2.user_id = u.id AND ur2.role = $2))
         AND ($3::text = '' OR u.status = $3)`,
      [search, role, status],
    );
    return Number(rows[0].count);
  },

  async countAdmins(): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*)::bigint
       FROM user_roles ur
       JOIN users u ON ur.user_id = u.id
       WHERE ur.role = 'admin' AND u.status != 'deleted'`,
      [],
    );
    return Number(rows[0].count);
  },
};