import { getPool, type TransactionClient } from "../db";

export interface AuditLogRow {
  id: string;
  admin_id: string;
  action_type: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: Date;
}

export interface AuditLogWithAdminRow extends AuditLogRow {
  admin_email: string | null;
}

export const auditLogRepository = {
  async insertWithinTx(
    tx: TransactionClient,
    adminId: string,
    actionType: string,
    entityType: string,
    entityId: string | null,
    details: Record<string, unknown>,
  ): Promise<void> {
    await tx.query(
      `INSERT INTO audit_log (admin_id, action_type, entity_type, entity_id, details) VALUES ($1, $2, $3, $4, $5)`,
      [adminId, actionType, entityType, entityId, details],
    );
  },

  async list(actionType: string, limit: number, offset: number): Promise<AuditLogWithAdminRow[]> {
    return (await getPool()).query<AuditLogWithAdminRow>(
      `SELECT a.id, a.admin_id, a.action_type, a.entity_type, a.entity_id, a.details, a.created_at,
              u.email AS admin_email
       FROM audit_log a JOIN users u ON a.admin_id = u.id
       WHERE ($1::text = '' OR a.action_type = $1)
       ORDER BY a.created_at DESC LIMIT $2 OFFSET $3`,
      [actionType, limit, offset],
    );
  },

  async countFiltered(actionType: string): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*)::bigint FROM audit_log WHERE ($1::text = '' OR action_type = $1)`,
      [actionType],
    );
    return Number(rows[0].count);
  },

  async listByEntity(entityType: string, entityId: string, limit: number): Promise<AuditLogWithAdminRow[]> {
    return (await getPool()).query<AuditLogWithAdminRow>(
      `SELECT a.id, a.admin_id, a.action_type, a.entity_type, a.entity_id, a.details, a.created_at,
              u.email AS admin_email
       FROM audit_log a
       JOIN users u ON a.admin_id = u.id
       WHERE a.entity_type = $1 AND a.entity_id = $2
       ORDER BY a.created_at DESC
       LIMIT $3`,
      [entityType, entityId, limit],
    );
  },
};