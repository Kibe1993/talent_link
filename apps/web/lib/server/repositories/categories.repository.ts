import { getPool, type TransactionClient, type QueryResult } from "../db";

export interface CategoryRow {
  id: string;
  name: string;
  type: string;
  active: boolean;
  created_at: Date;
  updated_at: Date;
}

async function query<T>(tx: TransactionClient | null, text: string, params: unknown[]): Promise<QueryResult<T>> {
  if (tx) return tx.query<T>(text, params);
  return (await getPool()).query<T>(text, params);
}

export const categoriesRepository = {
  async list(): Promise<CategoryRow[]> {
    return (await getPool()).query<CategoryRow>(
      `SELECT id, name, type, active, created_at, updated_at
       FROM categories WHERE deleted_at IS NULL ORDER BY type ASC, name ASC`,
    );
  },

  async create(tx: TransactionClient, name: string, type: string): Promise<CategoryRow> {
    const rows = await tx.query<CategoryRow>(
      `INSERT INTO categories (name, type, active) VALUES ($1, $2, true) RETURNING id, name, type, active, created_at, updated_at`,
      [name, type],
    );
    return rows[0];
  },

  async update(tx: TransactionClient, id: string, name: string, type: string, active: boolean): Promise<CategoryRow | null> {
    const rows = await tx.query<CategoryRow>(
      `UPDATE categories SET name = $2, type = $3, active = $4, updated_at = now()
       WHERE id = $1 AND deleted_at IS NULL RETURNING id, name, type, active, created_at, updated_at`,
      [id, name, type, active],
    );
    return rows[0] ?? null;
  },

  async softDelete(tx: TransactionClient, id: string): Promise<void> {
    await tx.query(
      `UPDATE categories SET deleted_at = now(), active = false, updated_at = now() WHERE id = $1 AND deleted_at IS NULL`,
      [id],
    );
  },
};