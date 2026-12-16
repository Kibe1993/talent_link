import { getPool, pgErrorCode, type TransactionClient, type QueryResult } from "../db";
import { DomainError, ErrConflict, ErrDatabaseUnavailable } from "../errors";
import { log } from "../logger";

export interface EmployerProfileRow {
  id: string;
  user_id: string;
  county_id: string | null;
  industry_id: string | null;
  organization: string;
  about: string;
  business_email: string;
  contact_name: string;
  contact_title: string;
  contact_phone: string;
  business_location: string;
  website: string;
  logo_storage_key: string | null;
  logo_cloudinary_public_id: string | null;
  logo_cloudinary_url: string | null;
  account_status: string;
  details: Record<string, unknown> | null;
  created_at: Date;
  updated_at: Date;
}

export interface SavedCandidateRow {
  id: string;
  employer_id: string;
  candidate_id: string;
  created_at: Date;
  name: string;
  headline: string;
  field: string;
  county_id: string | null;
}

export interface AdminEmployerListRow {
  id: string;
  clerk_user_id: string;
  email: string | null;
  status: string;
  created_at: Date;
  organization: string | null;
  contact_name: string | null;
  county_id: string | null;
}

export interface AdminEmployerDetailRow {
  id: string;
  clerk_user_id: string;
  email: string | null;
  status: string;
  created_at: Date;
  profile_id: string | null;
  organization: string | null;
  contact_name: string | null;
  county_id: string | null;
  about: string | null;
}

export interface RecentPaymentRow {
  id: string;
  amount_cents: number;
  status: string;
  created_at: Date;
}

export interface ActiveEntitlementWithTierRow {
  id: string;
  employer_id: string;
  unlocks_used: number;
  unlock_limit: number;
  expires_at: Date | null;
  tier: string;
}

export interface TrendRow {
  day: Date;
  count: bigint;
}

async function query<T>(tx: TransactionClient | null, text: string, params: unknown[]): Promise<QueryResult<T>> {
  if (tx) return tx.query<T>(text, params);
  return (await getPool()).query<T>(text, params);
}

export const employerProfilesRepository = {
  async findByUserId(userId: string): Promise<EmployerProfileRow | null> {
    const rows = await (await getPool()).query<EmployerProfileRow>(
      `SELECT * FROM employer_profiles WHERE user_id = $1`,
      [userId],
    );
    return rows[0] ?? null;
  },

  async findById(id: string): Promise<EmployerProfileRow | null> {
    const rows = await (await getPool()).query<EmployerProfileRow>(
      `SELECT * FROM employer_profiles WHERE id = $1`,
      [id],
    );
    return rows[0] ?? null;
  },

  async updateLogo(employerId: string, logo: {
    cloudinaryPublicId: string | null; cloudinaryUrl: string | null;
  }): Promise<void> {
    await (await getPool()).query(
      `UPDATE employer_profiles SET logo_cloudinary_public_id = $1, logo_cloudinary_url = $2, updated_at = now() WHERE id = $3`,
      [logo.cloudinaryPublicId, logo.cloudinaryUrl, employerId],
    );
  },

  async upsert(tx: TransactionClient | null, profile: {
    userId: string; countyId: string | null; industryId: string | null;
    organization: string; about: string; businessEmail: string;
    contactName: string; contactTitle: string; contactPhone: string;
    businessLocation: string; website: string; details: Record<string, unknown> | null;
    accountStatus?: "pending" | "active" | "suspended" | "deleted";
  }): Promise<EmployerProfileRow> {
    const accountStatus = profile.accountStatus ?? "active";
    try {
      const rows = await query<EmployerProfileRow>(
        tx,
        `INSERT INTO employer_profiles (
            user_id, county_id, industry_id,
            organization, about, business_email,
            contact_name, contact_title, contact_phone,
            business_location, website, details, account_status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        ON CONFLICT (user_id) DO UPDATE SET
            county_id = EXCLUDED.county_id,
            industry_id = EXCLUDED.industry_id,
            organization = EXCLUDED.organization,
            about = EXCLUDED.about,
            business_email = EXCLUDED.business_email,
            contact_name = EXCLUDED.contact_name,
            contact_title = EXCLUDED.contact_title,
            contact_phone = EXCLUDED.contact_phone,
            business_location = EXCLUDED.business_location,
            website = EXCLUDED.website,
            details = EXCLUDED.details,
            account_status = EXCLUDED.account_status,
            updated_at = now()
        RETURNING *`,
        [
          profile.userId, profile.countyId, profile.industryId,
          profile.organization, profile.about, profile.businessEmail,
          profile.contactName, profile.contactTitle, profile.contactPhone,
          profile.businessLocation, profile.website, profile.details, accountStatus,
        ],
      );
      return rows[0];
    } catch (err) {
      if (pgErrorCode(err) === "23505") {
        log.warn("employer.upsert.business_email_conflict", { userId: profile.userId });
        throw ErrConflict;
      }
      if (err instanceof DomainError && err.code === "database_unavailable") throw err;
      log.error("employer.upsert.db_error", { userId: profile.userId, err: err instanceof Error ? err.message : String(err) });
      throw ErrDatabaseUnavailable;
    }
  },

  async updateAccountStatus(
    tx: TransactionClient | null,
    id: string,
    status: "pending" | "active" | "suspended" | "deleted",
  ): Promise<EmployerProfileRow> {
    const rows = await query<EmployerProfileRow>(
      tx,
      `UPDATE employer_profiles SET account_status = $2, updated_at = now() WHERE id = $1 RETURNING *`,
      [id, status],
    );
    return rows[0];
  },

  async saveCandidate(employerId: string, candidateId: string): Promise<void> {
    await (await getPool()).query(
      `INSERT INTO saved_candidates (employer_id, candidate_id) VALUES ($1, $2) ON CONFLICT (employer_id, candidate_id) DO NOTHING`,
      [employerId, candidateId],
    );
  },

  async removeSavedCandidate(employerId: string, candidateId: string): Promise<void> {
    await (await getPool()).query(
      `DELETE FROM saved_candidates WHERE employer_id = $1 AND candidate_id = $2`,
      [employerId, candidateId],
    );
  },

  async listSavedCandidates(employerId: string, limit = 50, offset = 0): Promise<SavedCandidateRow[]> {
    return (await getPool()).query<SavedCandidateRow>(
      `SELECT sc.*, cp.name, cp.headline, cp.field, cp.county_id
       FROM saved_candidates sc
       JOIN candidate_profiles cp ON sc.candidate_id = cp.id
       WHERE sc.employer_id = $1
       ORDER BY sc.created_at DESC LIMIT $2 OFFSET $3`,
      [employerId, limit, offset],
    );
  },

  async countSaved(employerId: string): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*) FROM saved_candidates WHERE employer_id = $1`,
      [employerId],
    );
    return Number(rows[0].count);
  },

  async countUnlockedContacts(employerId: string): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*) FROM unlocked_contacts WHERE employer_id = $1`,
      [employerId],
    );
    return Number(rows[0].count);
  },

  async getRecentPayments(employerId: string): Promise<RecentPaymentRow[]> {
    return (await getPool()).query<RecentPaymentRow>(
      `SELECT id, amount_cents, status, created_at FROM payments WHERE employer_id = $1 ORDER BY created_at DESC LIMIT 5`,
      [employerId],
    );
  },

  async getActiveEntitlementWithTier(employerId: string): Promise<ActiveEntitlementWithTierRow | null> {
    const rows = await (await getPool()).query<ActiveEntitlementWithTierRow>(
      `SELECT e.id, e.employer_id, e.unlocks_used, e.unlock_limit, e.expires_at, p.name AS tier
       FROM entitlements e
       JOIN packages p ON e.package_id = p.id
       WHERE e.employer_id = $1 AND e.status = 'active' AND e.expires_at > now()
       ORDER BY e.expires_at DESC LIMIT 1`,
      [employerId],
    );
    return rows[0] ?? null;
  },

  async getSearchTrends(employerId: string, since: Date | null): Promise<TrendRow[]> {
    return (await getPool()).query<TrendRow>(
      `SELECT date_trunc('day', searched_at)::date AS day, count(*) AS count
       FROM search_events
       WHERE employer_id = $1 AND ($2::timestamptz IS NULL OR searched_at >= $2)
       GROUP BY day ORDER BY day`,
      [employerId, since],
    );
  },

  async getSaveTrends(employerId: string, since: Date | null): Promise<TrendRow[]> {
    return (await getPool()).query<TrendRow>(
      `SELECT date_trunc('day', created_at)::date AS day, count(*) AS count
       FROM saved_candidates
       WHERE employer_id = $1 AND ($2::timestamptz IS NULL OR created_at >= $2)
       GROUP BY day ORDER BY day`,
      [employerId, since],
    );
  },

  async getUnlockTrends(employerId: string, since: Date | null): Promise<TrendRow[]> {
    return (await getPool()).query<TrendRow>(
      `SELECT date_trunc('day', unlocked_at)::date AS day, count(*) AS count
       FROM unlocked_contacts
       WHERE employer_id = $1 AND ($2::timestamptz IS NULL OR unlocked_at >= $2)
       GROUP BY day ORDER BY day`,
      [employerId, since],
    );
  },

  async softDeleteByUserId(tx: TransactionClient | null, userId: string): Promise<void> {
    await query(
      tx,
      `UPDATE employer_profiles SET account_status = 'deleted', updated_at = now() WHERE user_id = $1`,
      [userId],
    );
  },

  async listForAdmin(search: string, status: string, limit: number, offset: number): Promise<AdminEmployerListRow[]> {
    return (await getPool()).query<AdminEmployerListRow>(
      `SELECT u.id, u.clerk_user_id, u.email, u.status, u.created_at,
              ep.organization, ep.contact_name, ep.county_id
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN employer_profiles ep ON ep.user_id = u.id
       WHERE ur.role = 'employer' AND u.status != 'deleted'
       AND ($1::text = '' OR ep.organization ILIKE '%' || $1 || '%')
       AND ($2::text = '' OR u.status = $2)
       ORDER BY u.created_at DESC
       LIMIT $3 OFFSET $4`,
      [search, status, limit, offset],
    );
  },

  async countForAdmin(search: string, status: string): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*)::bigint
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN employer_profiles ep ON ep.user_id = u.id
       WHERE ur.role = 'employer' AND u.status != 'deleted'
       AND ($1::text = '' OR ep.organization ILIKE '%' || $1 || '%')
       AND ($2::text = '' OR u.status = $2)`,
      [search, status],
    );
    return Number(rows[0].count);
  },

  async getDetailForAdmin(id: string): Promise<AdminEmployerDetailRow | null> {
    const rows = await (await getPool()).query<AdminEmployerDetailRow>(
      `SELECT u.id, u.clerk_user_id, u.email, u.status, u.created_at,
              ep.id AS profile_id, ep.organization, ep.contact_name, ep.county_id, ep.about
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN employer_profiles ep ON ep.user_id = u.id
       WHERE ur.role = 'employer' AND u.id = $1 AND u.status != 'deleted'`,
      [id],
    );
    return rows[0] ?? null;
  },
};