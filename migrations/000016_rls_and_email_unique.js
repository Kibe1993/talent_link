exports.up = async (pgm) => {
  await pgm.db.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique_idx
    ON users (email)
    WHERE email IS NOT NULL;
  `);

  const result = await pgm.db.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_type = 'BASE TABLE'
       AND table_name != 'pgmigrations'
     ORDER BY table_name`,
  );

  for (const row of result.rows) {
    await pgm.db.query(`ALTER TABLE ${row.table_name} ENABLE ROW LEVEL SECURITY;`);
  }

  await pgm.db.query(`
    CREATE OR REPLACE FUNCTION public.enable_rls_on_new_table()
    RETURNS event_trigger
    LANGUAGE plpgsql
    AS $$
    DECLARE
      obj record;
    BEGIN
      FOR obj IN
        SELECT * FROM pg_event_trigger_ddl_commands()
        WHERE command_tag = 'CREATE TABLE'
          AND schema_name = 'public'
      LOOP
        EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', obj.schema_name, obj.object_name);
      END LOOP;
    END;
    $$;

    DROP EVENT TRIGGER IF EXISTS auto_enable_rls_trigger;

    CREATE EVENT TRIGGER auto_enable_rls_trigger
      ON ddl_command_end
      WHEN TAG IN ('CREATE TABLE', 'CREATE TABLE AS')
      EXECUTE FUNCTION public.enable_rls_on_new_table();
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    DROP EVENT TRIGGER IF EXISTS auto_enable_rls_trigger;
    DROP FUNCTION IF EXISTS public.enable_rls_on_new_table();
  `);

  const result = await pgm.db.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_type = 'BASE TABLE'
       AND table_name != 'pgmigrations'
     ORDER BY table_name`,
  );

  for (const row of result.rows) {
    await pgm.db.query(`ALTER TABLE ${row.table_name} DISABLE ROW LEVEL SECURITY;`);
  }

  await pgm.db.query(`DROP INDEX IF EXISTS users_email_unique_idx;`);
};