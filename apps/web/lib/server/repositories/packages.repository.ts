import { getPool, type TransactionClient, type QueryResult } from "../db";

export interface PackageRow {
  id: string;
  name: string;
  description: string;
  price_cents: number;
  currency: string;
  access_duration_days: number;
  contact_unlock_limit: number;
  permitted_features: string[];
  package_type: string;
  active: boolean;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
}

async function query<T>(tx: TransactionClient | null, text: string, params: unknown[]): Promise<QueryResult<T>> {
  if (tx) return tx.query<T>(text, params);
  return (await getPool()).query<T>(text, params);
}

export const packagesRepository = {
  async findById(id: string): Promise<PackageRow | null> {
    const rows = await (await getPool()).query<PackageRow>(`SELECT * FROM packages WHERE id = $1`, [id]);
    return rows[0] ?? null;
  },

  async listActive(): Promise<PackageRow[]> {
    return (await getPool()).query<PackageRow>(
      `SELECT * FROM packages WHERE active = true ORDER BY package_type, price_cents`,
    );
  },

  async listByType(packageType: string): Promise<PackageRow[]> {
    return (await getPool()).query<PackageRow>(
      `SELECT * FROM packages WHERE package_type = $1 AND active = true ORDER BY price_cents`,
      [packageType],
    );
  },

  async listAll(): Promise<PackageRow[]> {
    return (await getPool()).query<PackageRow>(
      `SELECT id, name, description, price_cents, currency, access_duration_days,
              contact_unlock_limit, permitted_features, package_type, active, created_at, updated_at
       FROM packages WHERE deleted_at IS NULL ORDER BY created_at ASC`,
    );
  },

  async create(tx: TransactionClient, pkg: {
    name: string; description: string; priceCents: number; currency: string;
    accessDurationDays: number; contactUnlockLimit: number; permittedFeatures: string[]; packageType: string;
  }): Promise<PackageRow> {
    const rows = await tx.query<PackageRow>(
      `INSERT INTO packages (name, description, price_cents, currency, access_duration_days, contact_unlock_limit, permitted_features, package_type, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true) RETURNING *`,
      [pkg.name, pkg.description, pkg.priceCents, pkg.currency, pkg.accessDurationDays, pkg.contactUnlockLimit, pkg.permittedFeatures, pkg.packageType],
    );
    return rows[0];
  },

  async update(tx: TransactionClient, id: string, pkg: {
    name: string; description: string; priceCents: number; accessDurationDays: number;
    contactUnlockLimit: number; permittedFeatures: string[]; active: boolean;
  }): Promise<PackageRow | null> {
    const rows = await tx.query<PackageRow>(
      `UPDATE packages SET name = $2, description = $3, price_cents = $4, access_duration_days = $5,
              contact_unlock_limit = $6, permitted_features = $7, active = $8, updated_at = now()
       WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
      [id, pkg.name, pkg.description, pkg.priceCents, pkg.accessDurationDays, pkg.contactUnlockLimit, pkg.permittedFeatures, pkg.active],
    );
    return rows[0] ?? null;
  },

  async softDelete(tx: TransactionClient, id: string): Promise<void> {
    await tx.query(
      `UPDATE packages SET deleted_at = now(), active = false, updated_at = now() WHERE id = $1 AND deleted_at IS NULL`,
      [id],
    );
  },

  async countActiveEntitlements(packageId: string): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*)::bigint FROM entitlements WHERE package_id = $1 AND status = 'active'`,
      [packageId],
    );
    return Number(rows[0].count);
  },
};