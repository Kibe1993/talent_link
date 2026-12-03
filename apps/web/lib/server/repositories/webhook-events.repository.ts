import { getPool, type TransactionClient, type QueryResult } from "../db";

export interface WebhookEventRow {
  id: string;
  event_type: string;
  received_at: Date;
}

async function query<T>(tx: TransactionClient | null, text: string, params: unknown[]): Promise<QueryResult<T>> {
  if (tx) return tx.query<T>(text, params);
  return (await getPool()).query<T>(text, params);
}

export const webhookEventsRepository = {
  async markProcessed(tx: TransactionClient | null, svixId: string, eventType: string): Promise<boolean> {
    const rows = await query<{ id: string }>(
      tx,
      `INSERT INTO clerk_webhook_events (id, event_type) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [svixId, eventType],
    );
    return rows.length > 0;
  },

  async exists(svixId: string): Promise<boolean> {
    const rows = await (await getPool()).query<{ id: string }>(
      `SELECT id FROM clerk_webhook_events WHERE id = $1`,
      [svixId],
    );
    return rows.length > 0;
  },
};