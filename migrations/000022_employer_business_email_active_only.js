exports.up = async (pgm) => {
  await pgm.db.query(`
    DO $$
    DECLARE
      constraint_name text;
    BEGIN
      SELECT c.conname INTO constraint_name
      FROM pg_constraint c
      JOIN pg_class t ON c.conrelid = t.oid
      WHERE t.relname = 'employer_profiles'
        AND c.contype = 'u'
        AND array_length(c.conkey, 1) = 1
        AND EXISTS (
          SELECT 1 FROM pg_attribute a
          WHERE a.attrelid = t.oid
            AND a.attnum = c.conkey[1]
            AND a.attname = 'business_email'
        );

      IF constraint_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE employer_profiles DROP CONSTRAINT %I', constraint_name);
      END IF;
    END;
    $$;
  `);

  await pgm.db.query(`
    UPDATE employer_profiles ep
    SET account_status = 'deleted', updated_at = now()
    WHERE ep.account_status != 'deleted'
      AND ep.id IN (
        SELECT older.id
        FROM employer_profiles older
        JOIN employer_profiles newer
          ON older.business_email = newer.business_email
         AND older.id < newer.id
         AND older.account_status != 'deleted'
         AND newer.account_status != 'deleted'
      );
  `);

  await pgm.db.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS employer_profiles_business_email_active_idx
    ON employer_profiles (business_email)
    WHERE account_status != 'deleted';
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`DROP INDEX IF EXISTS employer_profiles_business_email_active_idx;`);
  await pgm.db.query(`ALTER TABLE employer_profiles ADD CONSTRAINT employer_profiles_business_email_key UNIQUE (business_email);`);
};