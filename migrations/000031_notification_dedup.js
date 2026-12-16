exports.up = async (pgm) => {
  await pgm.db.query(`
    ALTER TABLE notifications
      ADD COLUMN IF NOT EXISTS is_audit_legal boolean NOT NULL DEFAULT false;
  `);

  await pgm.db.query(`
    DELETE FROM notifications n1
    USING notifications n2
    WHERE n1.ctid < n2.ctid
      AND n1.recipient_id = n2.recipient_id
      AND n1.type = n2.type
      AND COALESCE(n1.entity_id, '00000000-0000-0000-0000-000000000000')
        = COALESCE(n2.entity_id, '00000000-0000-0000-0000-000000000000')
      AND date_trunc('hour', n1.created_at) = date_trunc('hour', n2.created_at);
  `);

  await pgm.db.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS notifications_dedup_idx
      ON notifications (
        recipient_id,
        type,
        COALESCE(entity_id, '00000000-0000-0000-0000-000000000000'),
        date_trunc('hour', created_at)
      );
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    DROP INDEX IF EXISTS notifications_dedup_idx;
    ALTER TABLE notifications DROP COLUMN IF EXISTS is_audit_legal;
  `);
};