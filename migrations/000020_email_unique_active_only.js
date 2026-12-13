exports.up = async (pgm) => {
  await pgm.db.query(`
    DROP INDEX IF EXISTS users_email_unique_idx;

    CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique_idx
      ON users (email)
      WHERE email IS NOT NULL AND status = 'active';
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    DROP INDEX IF EXISTS users_email_unique_idx;

    CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique_idx
      ON users (email)
      WHERE email IS NOT NULL;
  `);
};