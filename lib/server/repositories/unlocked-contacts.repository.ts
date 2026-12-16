import { getPool } from "../db";

export interface UnlockedContactListRow {
  id: string;
  candidate_id: string;
  unlocked_at: Date;
  name: string;
  headline: string;
  phone: string;
  email: string;
}

export interface UnlockedContactDetailRow extends UnlockedContactListRow {
  employer_id: string;
  entitlement_id: string;
}

export const unlockedContactsRepository = {
  async listForEmployer(employerId: string, limit = 50, offset = 0): Promise<UnlockedContactListRow[]> {
    return (await getPool()).query<UnlockedContactListRow>(
      `SELECT uc.id, uc.candidate_id, uc.unlocked_at, cp.name, cp.headline, cp.phone, cp.email
       FROM unlocked_contacts uc
       JOIN candidate_profiles cp ON uc.candidate_id = cp.id
       WHERE uc.employer_id = $1
       ORDER BY uc.unlocked_at DESC LIMIT $2 OFFSET $3`,
      [employerId, limit, offset],
    );
  },

  async countForEmployer(employerId: string): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*) FROM unlocked_contacts WHERE employer_id = $1`,
      [employerId],
    );
    return Number(rows[0].count);
  },

  async getWithCandidateContact(employerId: string, candidateId: string): Promise<UnlockedContactDetailRow | null> {
    const rows = await (await getPool()).query<UnlockedContactDetailRow>(
      `SELECT uc.id, uc.employer_id, uc.candidate_id, uc.entitlement_id, uc.unlocked_at,
              cp.name, cp.headline, cp.phone, cp.email
       FROM unlocked_contacts uc
       JOIN candidate_profiles cp ON uc.candidate_id = cp.id
       WHERE uc.employer_id = $1 AND uc.candidate_id = $2`,
      [employerId, candidateId],
    );
    return rows[0] ?? null;
  },
};