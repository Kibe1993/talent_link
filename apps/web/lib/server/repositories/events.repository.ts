import { getPool, type TransactionClient, type QueryResult } from "../db";

export interface SearchEventRow {
  id: string;
  employer_id: string;
  query: string;
  filters: Record<string, unknown>;
  result_count: number;
  searched_at: Date;
}

export interface ProfileViewRow {
  id: string;
  candidate_id: string;
  viewer_id: string | null;
  viewer_role: string;
  viewed_at: Date;
}

export interface RecentActivityRow {
  id: string;
  admin_id: string;
  action_type: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: Date;
  admin_email: string | null;
}

export interface SearchTrendRow {
  day: Date;
  count: bigint;
}

async function query<T>(tx: TransactionClient | null, text: string, params: unknown[]): Promise<QueryResult<T>> {
  if (tx) return tx.query<T>(text, params);
  return (await getPool()).query<T>(text, params);
}

export const eventsRepository = {
  async insertProfileView(tx: TransactionClient | null, candidateId: string, viewerId: string | null, viewerRole: string): Promise<void> {
    await query(
      tx,
      `INSERT INTO profile_views (candidate_id, viewer_id, viewer_role) VALUES ($1, $2, $3)`,
      [candidateId, viewerId, viewerRole],
    );
  },

  async insertSearchEvent(tx: TransactionClient | null, employerId: string, searchQuery: string, filters: Record<string, unknown>, resultCount: number): Promise<void> {
    await query(
      tx,
      `INSERT INTO search_events (employer_id, query, filters, result_count) VALUES ($1, $2, $3, $4)`,
      [employerId, searchQuery, filters, resultCount],
    );
  },

  async countProfileViewsForCandidate(candidateId: string): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*) FROM profile_views WHERE candidate_id = $1 AND viewer_role = 'employer'`,
      [candidateId],
    );
    return Number(rows[0].count);
  },

  async countDistinctViewedForEmployer(employerId: string): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(DISTINCT candidate_id) FROM profile_views WHERE viewer_id = $1 AND viewer_role = 'employer'`,
      [employerId],
    );
    return Number(rows[0].count);
  },

  async countEmployerSearches(employerId: string): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*) FROM search_events WHERE employer_id = $1`,
      [employerId],
    );
    return Number(rows[0].count);
  },

  async getSearchTrends(employerId: string, since: Date): Promise<SearchTrendRow[]> {
    return (await getPool()).query<SearchTrendRow>(
      `SELECT date_trunc('day', searched_at) AS day, count(*) AS count
       FROM search_events WHERE employer_id = $1 AND searched_at >= $2 GROUP BY day ORDER BY day`,
      [employerId, since],
    );
  },

  async listRecentActivity(limit: number): Promise<RecentActivityRow[]> {
    return (await getPool()).query<RecentActivityRow>(
      `SELECT a.id, a.admin_id, a.action_type, a.entity_type, a.entity_id, a.details, a.created_at, u.email AS admin_email
       FROM audit_log a JOIN users u ON a.admin_id = u.id
       ORDER BY a.created_at DESC LIMIT $1`,
      [limit],
    );
  },
};