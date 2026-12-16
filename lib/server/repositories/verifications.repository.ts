import { getPool, type TransactionClient, type QueryResult } from "../db";

export type VerificationSubjectType = "candidate" | "employer";

export interface VerificationRow {
  id: string;
  candidate_id: string | null;
  employer_id: string | null;
  subject_type: VerificationSubjectType;
  document_type: string | null;
  status: string;
  reviewer_id: string | null;
  review_date: Date | null;
  review_notes: string;
  premium_category_awarded: string | null;
  storage_key: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface PendingVerificationRow extends VerificationRow {
  candidate_name: string | null;
}

export interface ScreeningRecordRow {
  id: string;
  verification_id: string;
  check_type: string;
  outcome: string;
  notes: string;
  created_at: Date;
}

export interface VerificationQueueRow {
  id: string;
  candidate_id: string | null;
  employer_id: string | null;
  subject_type: VerificationSubjectType;
  document_type: string | null;
  status: string;
  created_at: Date;
  updated_at: Date;
  candidate_name: string | null;
  organization: string | null;
}

async function query<T>(tx: TransactionClient | null, text: string, params: unknown[]): Promise<QueryResult<T>> {
  if (tx) return tx.query<T>(text, params);
  return (await getPool()).query<T>(text, params);
}

export const verificationsRepository = {
  async create(tx: TransactionClient, candidateId: string, documentType: string | null, storageKey: string | null): Promise<VerificationRow> {
    const rows = await tx.query<VerificationRow>(
      `INSERT INTO verifications (subject_type, candidate_id, document_type, status, storage_key) VALUES ('candidate', $1, $2, 'pending', $3) RETURNING *`,
      [candidateId, documentType, storageKey],
    );
    return rows[0];
  },

  async createForEmployer(tx: TransactionClient, employerId: string): Promise<VerificationRow> {
    const rows = await tx.query<VerificationRow>(
      `INSERT INTO verifications (subject_type, employer_id, document_type, status) VALUES ('employer', $1, NULL, 'pending') RETURNING *`,
      [employerId],
    );
    return rows[0];
  },

  async findPendingForEmployer(employerId: string): Promise<VerificationRow | null> {
    const rows = await (await getPool()).query<VerificationRow>(
      `SELECT * FROM verifications WHERE employer_id = $1 AND status = 'pending' ORDER BY created_at DESC LIMIT 1`,
      [employerId],
    );
    return rows[0] ?? null;
  },

  async findPendingForCandidate(candidateId: string): Promise<VerificationRow | null> {
    const rows = await (await getPool()).query<VerificationRow>(
      `SELECT * FROM verifications WHERE candidate_id = $1 AND status = 'pending' ORDER BY created_at DESC LIMIT 1`,
      [candidateId],
    );
    return rows[0] ?? null;
  },

  async findApprovedForEmployer(employerId: string): Promise<VerificationRow | null> {
    const rows = await (await getPool()).query<VerificationRow>(
      `SELECT * FROM verifications WHERE employer_id = $1 AND status = 'approved' ORDER BY created_at DESC LIMIT 1`,
      [employerId],
    );
    return rows[0] ?? null;
  },

  async findLatestForEmployer(employerId: string): Promise<VerificationRow | null> {
    const rows = await (await getPool()).query<VerificationRow>(
      `SELECT * FROM verifications WHERE employer_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [employerId],
    );
    return rows[0] ?? null;
  },

  async findById(id: string): Promise<VerificationRow | null> {
    const rows = await (await getPool()).query<VerificationRow>(`SELECT * FROM verifications WHERE id = $1`, [id]);
    return rows[0] ?? null;
  },

  async listPending(limit = 50, offset = 0): Promise<PendingVerificationRow[]> {
    return (await getPool()).query<PendingVerificationRow>(
      `SELECT v.*, cp.name AS candidate_name
       FROM verifications v JOIN candidate_profiles cp ON v.candidate_id = cp.id
       WHERE v.status = 'pending' AND v.subject_type = 'candidate' ORDER BY v.created_at ASC LIMIT $1 OFFSET $2`,
      [limit, offset],
    );
  },

  async listForCandidate(candidateId: string, limit = 50, offset = 0): Promise<VerificationRow[]> {
    return (await getPool()).query<VerificationRow>(
      `SELECT * FROM verifications WHERE candidate_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [candidateId, limit, offset],
    );
  },

  async decide(tx: TransactionClient, params: {
    id: string; status: string; reviewerId: string; reviewNotes: string; premiumCategoryAwarded: string | null;
  }): Promise<VerificationRow | null> {
    const rows = await tx.query<VerificationRow>(
      `UPDATE verifications
       SET status = $2, reviewer_id = $3, review_date = now(), review_notes = $4,
           premium_category_awarded = $5, updated_at = now()
       WHERE id = $1 AND status = 'pending' RETURNING *`,
      [params.id, params.status, params.reviewerId, params.reviewNotes, params.premiumCategoryAwarded],
    );
    return rows[0] ?? null;
  },

  async batchApproveForCandidate(tx: TransactionClient, params: {
    candidateId: string; reviewerId: string; reviewNotes: string; premiumCategoryAwarded: string;
  }): Promise<number> {
    const rows = await tx.query<{ count: bigint }>(
      `WITH updated AS (
         UPDATE verifications
         SET status = 'approved', reviewer_id = $2, review_date = now(), review_notes = $3,
             premium_category_awarded = $4, updated_at = now()
         WHERE candidate_id = $1 AND status = 'pending'
         RETURNING 1
       )
       SELECT count(*)::bigint FROM updated`,
      [params.candidateId, params.reviewerId, params.reviewNotes, params.premiumCategoryAwarded],
    );
    return Number(rows[0]?.count ?? 0);
  },

  async listForQueue(limit: number, offset: number): Promise<VerificationQueueRow[]> {
    return (await getPool()).query<VerificationQueueRow>(
      `SELECT * FROM (
         SELECT v.id, v.candidate_id, NULL::uuid AS employer_id, v.subject_type, v.document_type,
                v.status, v.created_at, v.updated_at, cp.name AS candidate_name, NULL::text AS organization
         FROM verifications v
         JOIN candidate_profiles cp ON v.candidate_id = cp.id
         WHERE v.status = 'pending' AND v.subject_type = 'candidate'
         UNION ALL
         SELECT v.id, NULL::uuid AS candidate_id, v.employer_id, v.subject_type, v.document_type,
                v.status, v.created_at, v.updated_at, NULL::text AS candidate_name, ep.organization AS organization
         FROM verifications v
         JOIN employer_profiles ep ON v.employer_id = ep.id
         WHERE v.status = 'pending' AND v.subject_type = 'employer'
       ) t
       ORDER BY created_at ASC
       LIMIT $1 OFFSET $2`,
      [limit, offset],
    );
  },

  async countPending(): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*)::bigint FROM verifications WHERE status = 'pending'`,
    );
    return Number(rows[0].count);
  },

  async countPendingForCandidates(): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*)::bigint FROM verifications WHERE status = 'pending' AND subject_type = 'candidate'`,
    );
    return Number(rows[0].count);
  },

  async countPendingForEmployers(): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*)::bigint FROM verifications WHERE status = 'pending' AND subject_type = 'employer'`,
    );
    return Number(rows[0].count);
  },

  async listForQueueBySubjectType(subjectType: VerificationSubjectType, limit: number, offset: number): Promise<VerificationQueueRow[]> {
    if (subjectType === "candidate") {
      return (await getPool()).query<VerificationQueueRow>(
        `SELECT v.id, v.candidate_id, NULL::uuid AS employer_id, v.subject_type, v.document_type,
                v.status, v.created_at, v.updated_at, cp.name AS candidate_name, NULL::text AS organization
         FROM verifications v
         JOIN candidate_profiles cp ON v.candidate_id = cp.id
         WHERE v.status = 'pending' AND v.subject_type = 'candidate' AND cp.profile_status != 'deleted'
         ORDER BY v.created_at ASC
         LIMIT $1 OFFSET $2`,
        [limit, offset],
      );
    }
    return (await getPool()).query<VerificationQueueRow>(
      `SELECT v.id, NULL::uuid AS candidate_id, v.employer_id, v.subject_type, v.document_type,
              v.status, v.created_at, v.updated_at, NULL::text AS candidate_name, ep.organization AS organization
       FROM verifications v
       JOIN employer_profiles ep ON v.employer_id = ep.id
       WHERE v.status = 'pending' AND v.subject_type = 'employer' AND ep.account_status != 'deleted'
       ORDER BY v.created_at ASC
       LIMIT $1 OFFSET $2`,
      [limit, offset],
    );
  },

  async countPendingForSubjectType(subjectType: VerificationSubjectType): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*)::bigint FROM verifications WHERE status = 'pending' AND subject_type = $1`,
      [subjectType],
    );
    return Number(rows[0].count);
  },

  async deleteByCandidateProfileId(tx: TransactionClient, profileId: string): Promise<void> {
    await tx.query(`DELETE FROM verifications WHERE candidate_id = $1`, [profileId]);
  },

  async deleteByEmployerProfileId(tx: TransactionClient, profileId: string): Promise<void> {
    await tx.query(`DELETE FROM verifications WHERE employer_id = $1`, [profileId]);
  },

  async createScreeningRecord(tx: TransactionClient, record: {
    verificationId: string; checkType: string; outcome: string; notes: string;
  }): Promise<ScreeningRecordRow> {
    const rows = await tx.query<ScreeningRecordRow>(
      `INSERT INTO verification_screening_records (verification_id, check_type, outcome, notes) VALUES ($1, $2, $3, $4) RETURNING *`,
      [record.verificationId, record.checkType, record.outcome, record.notes],
    );
    return rows[0];
  },

  async listScreeningRecords(verificationId: string, limit = 50, offset = 0): Promise<ScreeningRecordRow[]> {
    return (await getPool()).query<ScreeningRecordRow>(
      `SELECT * FROM verification_screening_records WHERE verification_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [verificationId, limit, offset],
    );
  },
};