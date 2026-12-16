import { getPool, type TransactionClient, type QueryResult } from "../db";

export interface MessageRow {
  id: string;
  employer_id: string;
  candidate_id: string;
  sender_role: string;
  subject: string;
  body: string;
  read: boolean;
  created_at: Date;
}

export interface MessageWithPartiesRow extends MessageRow {
  candidate_name: string;
  employer_name: string;
}

async function query<T>(tx: TransactionClient | null, text: string, params: unknown[]): Promise<QueryResult<T>> {
  if (tx) return tx.query<T>(text, params);
  return (await getPool()).query<T>(text, params);
}

export const messagesRepository = {
  async insert(tx: TransactionClient, msg: {
    employerId: string; candidateId: string; senderRole: string; subject: string; body: string;
  }): Promise<MessageRow> {
    const rows = await tx.query<MessageRow>(
      `INSERT INTO messages (employer_id, candidate_id, sender_role, subject, body) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [msg.employerId, msg.candidateId, msg.senderRole, msg.subject, msg.body],
    );
    return rows[0];
  },

  async listForCandidate(candidateId: string, unreadOnly: boolean, limit = 50, offset = 0): Promise<MessageWithPartiesRow[]> {
    return (await getPool()).query<MessageWithPartiesRow>(
      `SELECT m.*, cp.name AS candidate_name, ep.organization AS employer_name
       FROM messages m
       JOIN candidate_profiles cp ON m.candidate_id = cp.id
       JOIN employer_profiles ep ON m.employer_id = ep.id
       WHERE m.candidate_id = $1 AND ($2 = false OR m.read = false)
       ORDER BY m.created_at DESC LIMIT $3 OFFSET $4`,
      [candidateId, unreadOnly, limit, offset],
    );
  },

  async listForEmployer(employerId: string, unreadOnly: boolean, limit = 50, offset = 0): Promise<MessageWithPartiesRow[]> {
    return (await getPool()).query<MessageWithPartiesRow>(
      `SELECT m.*, cp.name AS candidate_name, ep.organization AS employer_name
       FROM messages m
       JOIN candidate_profiles cp ON m.candidate_id = cp.id
       JOIN employer_profiles ep ON m.employer_id = ep.id
       WHERE m.employer_id = $1 AND ($2 = false OR m.read = false)
       ORDER BY m.created_at DESC LIMIT $3 OFFSET $4`,
      [employerId, unreadOnly, limit, offset],
    );
  },

  async countUnreadForCandidate(candidateId: string): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*) FROM messages WHERE candidate_id = $1 AND sender_role = 'employer' AND read = false`,
      [candidateId],
    );
    return Number(rows[0].count);
  },

  async countUnreadForEmployer(employerId: string): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*) FROM messages WHERE employer_id = $1 AND sender_role = 'candidate' AND read = false`,
      [employerId],
    );
    return Number(rows[0].count);
  },

  async getById(id: string): Promise<MessageRow | null> {
    const rows = await (await getPool()).query<MessageRow>(`SELECT * FROM messages WHERE id = $1`, [id]);
    return rows[0] ?? null;
  },

  async markRead(tx: TransactionClient, id: string): Promise<void> {
    await tx.query(`UPDATE messages SET read = true WHERE id = $1 AND read = false`, [id]);
  },

  async checkCandidateUnlocked(employerId: string, candidateId: string): Promise<boolean> {
    const rows = await (await getPool()).query<{ "?column?": number }>(
      `SELECT 1 FROM unlocked_contacts WHERE employer_id = $1 AND candidate_id = $2`,
      [employerId, candidateId],
    );
    return rows.length > 0;
  },
};