exports.up = async (pgm) => {
  await pgm.db.query(`
    CREATE TABLE rate_limit_buckets (
        key text PRIMARY KEY,
        count int NOT NULL DEFAULT 0,
        reset_at timestamptz NOT NULL DEFAULT now()
    );
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`DROP TABLE IF EXISTS rate_limit_buckets;`);
};