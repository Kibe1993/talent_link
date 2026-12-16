import { getPool, type TransactionClient, type QueryResult } from "../db";

export interface NotificationRow {
  id: string;
  recipient_id: string;
  type: string;
  title: string;
  body: string;
  read: boolean;
  entity_type: string | null;
  entity_id: string | null;
  created_at: Date;
}

async function query<T>(tx: TransactionClient | null, text: string, params: unknown[]): Promise<QueryResult<T>> {
  if (tx) return tx.query<T>(text, params);
  return (await getPool()).query<T>(text, params);
}

export const notificationsRepository = {
  async create(tx: TransactionClient | null, notification: {
    recipientId: string;
    type: string;
    title: string;
    body: string;
    entityType?: string | null;
    entityId?: string | null;
    isAuditLegal?: boolean;
  }): Promise<NotificationRow | null> {
    const rows = await query<NotificationRow>(
      tx,
      `INSERT INTO notifications (recipient_id, type, title, body, entity_type, entity_id, is_audit_legal)
       VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING RETURNING *`,
      [notification.recipientId, notification.type, notification.title, notification.body, notification.entityType ?? null, notification.entityId ?? null, notification.isAuditLegal ?? false],
    );
    return rows[0] ?? null;
  },

  async listForUser(userId: string, limit: number, offset: number): Promise<NotificationRow[]> {
    return (await getPool()).query<NotificationRow>(
      `SELECT * FROM notifications WHERE recipient_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [userId, limit, offset],
    );
  },

  async markRead(id: string, userId: string): Promise<NotificationRow | null> {
    const rows = await (await getPool()).query<NotificationRow>(
      `UPDATE notifications SET read = true WHERE id = $1 AND recipient_id = $2 RETURNING *`,
      [id, userId],
    );
    return rows[0] ?? null;
  },

  async countUnread(userId: string): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*)::bigint FROM notifications WHERE recipient_id = $1 AND read = false`,
      [userId],
    );
    return Number(rows[0].count);
  },

  async existsByEvent(recipientId: string, type: string, entityId: string | null): Promise<boolean> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*)::bigint FROM notifications
       WHERE recipient_id = $1 AND type = $2
       AND ($3::uuid IS NULL OR entity_id = $3)
       AND created_at > now() - interval '24 hours'`,
      [recipientId, type, entityId],
    );
    return Number(rows[0].count) > 0;
  },
};