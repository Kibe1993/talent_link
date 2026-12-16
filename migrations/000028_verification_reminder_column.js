exports.up = async (pgm) => {
  await pgm.db.query(`
    ALTER TABLE verifications
      ADD COLUMN IF NOT EXISTS last_reminder_at timestamptz;
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    ALTER TABLE verifications
      DROP COLUMN IF EXISTS last_reminder_at;
  `);
};