import { getPool, type TransactionClient, type QueryResult } from "../db";

export type ApplicationMethod = "written" | "prefilled";

export interface ApplicationRow {
  id: string;
  candidate_id: string;
  employer_id: string;
  job_id: string;
  status: string;
  message: string | null;
  method: ApplicationMethod | null;
  structured_data: Record<string, unknown> | null;
  snapshot: Record<string, unknown> | null;
  resume_storage_key: string | null;
  application_reference: string | null;
  cv_choice: ApplicationMethod | null;
  cv_content: string | null;
  additional_resume_storage_key: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface ApplicationWithDetailsRow extends ApplicationRow {
  candidate_name: string;
  job_title: string;
  employer_organization: string;
}

async function query<T>(tx: TransactionClient | null, text: string, params: unknown[]): Promise<QueryResult<T>> {
  if (tx) return tx.query<T>(text, params);
  return (await getPool()).query<T>(text, params);
}

export const applicationsRepository = {
  async create(tx: TransactionClient, application: {
    candidateId: string; employerId: string; jobId: string; message: string | null;
  }): Promise<ApplicationRow> {
    const rows = await tx.query<ApplicationRow>(
      `INSERT INTO applications (candidate_id, employer_id, job_id, message)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [application.candidateId, application.employerId, application.jobId, application.message],
    );
    return rows[0];
  },

  async findById(id: string): Promise<ApplicationRow | null> {
    const rows = await (await getPool()).query<ApplicationRow>(
      `SELECT * FROM applications WHERE id = $1`,
      [id],
    );
    return rows[0] ?? null;
  },

  async listForCandidate(candidateId: string, limit = 50, offset = 0): Promise<ApplicationWithDetailsRow[]> {
    return (await getPool()).query<ApplicationWithDetailsRow>(
      `SELECT a.*, cp.name AS candidate_name, j.title AS job_title, ep.organization AS employer_organization
       FROM applications a
       JOIN candidate_profiles cp ON a.candidate_id = cp.id
       JOIN jobs j ON a.job_id = j.id
       JOIN employer_profiles ep ON a.employer_id = ep.id
       WHERE a.candidate_id = $1
       ORDER BY a.created_at DESC LIMIT $2 OFFSET $3`,
      [candidateId, limit, offset],
    );
  },

  async listForJob(jobId: string, limit = 50, offset = 0): Promise<ApplicationWithDetailsRow[]> {
    return (await getPool()).query<ApplicationWithDetailsRow>(
      `SELECT a.*, cp.name AS candidate_name, j.title AS job_title, ep.organization AS employer_organization
       FROM applications a
       JOIN candidate_profiles cp ON a.candidate_id = cp.id
       JOIN jobs j ON a.job_id = j.id
       JOIN employer_profiles ep ON a.employer_id = ep.id
       WHERE a.job_id = $1
       ORDER BY a.created_at DESC LIMIT $2 OFFSET $3`,
      [jobId, limit, offset],
    );
  },

  async updateStatus(tx: TransactionClient, id: string, status: string): Promise<ApplicationRow | null> {
    const rows = await tx.query<ApplicationRow>(
      `UPDATE applications SET status = $2, updated_at = now() WHERE id = $1 AND status = 'pending' RETURNING *`,
      [id, status],
    );
    return rows[0] ?? null;
  },

  async countByJob(jobId: string): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*)::bigint FROM applications WHERE job_id = $1`,
      [jobId],
    );
    return Number(rows[0].count);
  },

  async countByCandidate(candidateId: string): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*)::bigint FROM applications WHERE candidate_id = $1`,
      [candidateId],
    );
    return Number(rows[0].count);
  },

  async createWithSnapshot(tx: TransactionClient, input: {
    candidateId: string;
    employerId: string;
    jobId: string;
    message: string | null;
    method: ApplicationMethod;
    structuredData: Record<string, unknown>;
    snapshot: Record<string, unknown>;
    resumeStorageKey: string | null;
    applicationReference: string;
    cvChoice: ApplicationMethod | null;
    cvContent: string | null;
    additionalResumeStorageKey: string | null;
  }): Promise<ApplicationRow> {
    const rows = await tx.query<ApplicationRow>(
      `INSERT INTO applications
         (candidate_id, employer_id, job_id, message, method, structured_data, snapshot,
          resume_storage_key, application_reference, cv_choice, cv_content, additional_resume_storage_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
      [
        input.candidateId,
        input.employerId,
        input.jobId,
        input.message,
        input.method,
        JSON.stringify(input.structuredData),
        JSON.stringify(input.snapshot),
        input.resumeStorageKey,
        input.applicationReference,
        input.cvChoice,
        input.cvContent,
        input.additionalResumeStorageKey,
      ],
    );
    return rows[0];
  },

  async nextReferenceSequence(tx: TransactionClient | null = null): Promise<number> {
    const rows = await query<{ nextval: bigint }>(
      tx,
      `SELECT nextval('application_ref_seq')::bigint AS nextval`,
      [],
    );
    return Number(rows[0].nextval);
  },
};