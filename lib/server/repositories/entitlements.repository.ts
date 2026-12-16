import { getPool, type TransactionClient, type QueryResult } from "../db";

export interface EntitlementRow {
  id: string;
  employer_id: string;
  package_id: string | null;
  payment_id: string | null;
  amount_cents: number;
  currency: string;
  status: string;
  unlocks_used: number;
  unlock_limit: number;
  starts_at: Date;
  expires_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface ActiveEntitlementRow {
  id: string;
  employer_id: string;
  unlock_limit: number;
  unlocks_used: number;
  expires_at: Date | null;
}

export interface UnlockedContactRow {
  id: string;
  employer_id: string;
  candidate_id: string;
  entitlement_id: string;
  unlocked_at: Date;
}

export interface UnlockedContactWithCandidateRow {
  id: string;
  candidate_id: string;
  unlocked_at: Date;
  name: string;
  headline: string;
  phone: string;
  email: string;
}

export interface CandidateContactRow {
  phone: string;
  email: string;
}

async function query<T>(tx: TransactionClient | null, text: string, params: unknown[]): Promise<QueryResult<T>> {
  if (tx) return tx.query<T>(text, params);
  return (await getPool()).query<T>(text, params);
}

export const entitlementsRepository = {
  async getActiveForEmployer(employerId: string): Promise<ActiveEntitlementRow | null> {
    const rows = await (await getPool()).query<ActiveEntitlementRow>(
      `SELECT id, employer_id, unlock_limit, unlocks_used, expires_at
       FROM entitlements
       WHERE employer_id = $1 AND status = 'active' AND expires_at > now()
       ORDER BY expires_at DESC LIMIT 1`,
      [employerId],
    );
    return rows[0] ?? null;
  },

  async getActiveForUpdate(tx: TransactionClient, employerId: string): Promise<EntitlementRow | null> {
    const rows = await tx.query<EntitlementRow>(
      `SELECT * FROM entitlements
       WHERE employer_id = $1 AND status = 'active'
       ORDER BY expires_at DESC LIMIT 1 FOR UPDATE`,
      [employerId],
    );
    return rows[0] ?? null;
  },

  async checkAlreadyUnlocked(employerId: string, candidateId: string, tx: TransactionClient | null = null): Promise<boolean> {
    const rows = await query<{ "?column?": number }>(
      tx,
      `SELECT 1 FROM unlocked_contacts WHERE employer_id = $1 AND candidate_id = $2`,
      [employerId, candidateId],
    );
    return rows.length > 0;
  },

  async insertUnlockedContact(
    tx: TransactionClient,
    employerId: string,
    candidateId: string,
    entitlementId: string,
  ): Promise<UnlockedContactRow | null> {
    const rows = await tx.query<UnlockedContactRow>(
      `INSERT INTO unlocked_contacts (employer_id, candidate_id, entitlement_id)
       VALUES ($1, $2, $3) ON CONFLICT (employer_id, candidate_id) DO NOTHING
       RETURNING id, employer_id, candidate_id, entitlement_id, unlocked_at`,
      [employerId, candidateId, entitlementId],
    );
    return rows[0] ?? null;
  },

  async incrementUnlocksUsed(tx: TransactionClient, entitlementId: string): Promise<void> {
    await tx.query(
      `UPDATE entitlements SET unlocks_used = unlocks_used + 1, updated_at = now() WHERE id = $1`,
      [entitlementId],
    );
  },

  async countActive(): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*)::bigint FROM entitlements WHERE status = 'active'`,
    );
    return Number(rows[0].count);
  },

  async listUnlocked(employerId: string, limit = 50, offset = 0): Promise<UnlockedContactWithCandidateRow[]> {
    return (await getPool()).query<UnlockedContactWithCandidateRow>(
      `SELECT uc.id, uc.candidate_id, uc.unlocked_at, cp.name, cp.headline, cp.phone, cp.email
       FROM unlocked_contacts uc
       JOIN candidate_profiles cp ON uc.candidate_id = cp.id
       WHERE uc.employer_id = $1
       ORDER BY uc.unlocked_at DESC LIMIT $2 OFFSET $3`,
      [employerId, limit, offset],
    );
  },

  async getCandidateContact(candidateId: string): Promise<CandidateContactRow | null> {
    const rows = await (await getPool()).query<CandidateContactRow>(
      `SELECT phone, email FROM candidate_profiles WHERE id = $1`,
      [candidateId],
    );
    return rows[0] ?? null;
  },

  async create(tx: TransactionClient, entitlement: {
    employerId: string; packageId: string; paymentId: string;
    amountCents: number; currency: string; unlockLimit: number; accessDays: number;
  }): Promise<EntitlementRow | undefined> {
    const rows = await tx.query<EntitlementRow>(
      `INSERT INTO entitlements (employer_id, package_id, payment_id, amount_cents, currency, status, unlock_limit, starts_at, expires_at)
       VALUES ($1, $2, $3, $4, $5, 'active', $6, now(), now() + make_interval(days => $7))
       ON CONFLICT (payment_id) DO NOTHING RETURNING *`,
      [entitlement.employerId, entitlement.packageId, entitlement.paymentId, entitlement.amountCents, entitlement.currency, entitlement.unlockLimit, entitlement.accessDays],
    );
    return rows[0];
  },
};