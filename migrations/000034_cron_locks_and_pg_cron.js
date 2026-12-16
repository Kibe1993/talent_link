exports.up = async (pgm) => {
  await pgm.db.query(`
    CREATE TABLE cron_locks (
        job_name text PRIMARY KEY,
        locked_at timestamptz NOT NULL,
        expires_at timestamptz NOT NULL
    );

    ALTER TABLE cron_locks ENABLE ROW LEVEL SECURITY;
  `);

  try {
    await pgm.db.query(`CREATE EXTENSION IF NOT EXISTS pg_cron`);

    await pgm.db.query(`
      SELECT cron.schedule(
        'notifications_cleanup_daily',
        '0 3 * * *',
        $$DELETE FROM notifications WHERE created_at < now() - interval '90 days' AND COALESCE(is_audit_legal, false) = false$$
      );

      SELECT cron.schedule(
        'rate_limit_cleanup_hourly',
        '0 * * * *',
        $$DELETE FROM rate_limit_buckets WHERE reset_at < now() LIMIT 5000$$
      );
    `);
  } catch {
    // pg_cron extension may be restricted by Supabase plan.
    // These jobs can be set up manually via Supabase SQL editor.
  }
};

exports.down = async (pgm) => {
  try {
    await pgm.db.query(`SELECT cron.unschedule('notifications_cleanup_daily')`);
    await pgm.db.query(`SELECT cron.unschedule('rate_limit_cleanup_hourly')`);
  } catch {
    // pg_cron not available — nothing to unschedule.
  }

  await pgm.db.query(`DROP TABLE IF EXISTS cron_locks;`);
};