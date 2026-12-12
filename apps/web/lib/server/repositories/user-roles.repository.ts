import { getPool, type TransactionClient, type QueryResult } from "../db";

export interface RoleRow {
  role: string;
}

async function query<T>(tx: TransactionClient | null, text: string, params: unknown[]): Promise<QueryResult<T>> {
  if (tx) return tx.query<T>(text, params);
  return (await getPool()).query<T>(text, params);
}

export const userRolesRepository = {
  async findByUserId(userId: string): Promise<string[]> {
    const rows = await (await getPool()).query<RoleRow>(
      `SELECT role FROM user_roles WHERE user_id = $1 ORDER BY role`,
      [userId],
    );
    return rows.map((r) => r.role);
  },

  async insert(tx: TransactionClient | null, userId: string, role: string): Promise<void> {
    await query(
      tx,
      `INSERT INTO user_roles (user_id, role) VALUES ($1, $2) ON CONFLICT (user_id, role) DO NOTHING`,
      [userId, role],
    );
  },

  async delete(tx: TransactionClient | null, userId: string, role: string): Promise<void> {
    await query(
      tx,
      `DELETE FROM user_roles WHERE user_id = $1 AND role = $2`,
      [userId, role],
    );
  },

  async deleteAllForUser(tx: TransactionClient | null, userId: string): Promise<void> {
    await query(
      tx,
      `DELETE FROM user_roles WHERE user_id = $1`,
      [userId],
    );
  },
};