exports.up = async (pgm) => {
  await pgm.db.query(`
    ALTER TABLE applications
      ADD COLUMN IF NOT EXISTS cv_choice text CHECK (cv_choice IN ('written', 'prefilled')),
      ADD COLUMN IF NOT EXISTS cv_content text,
      ADD COLUMN IF NOT EXISTS additional_resume_storage_key text;
  `);

  await pgm.db.query(`
    UPDATE applications SET method = 'written' WHERE method = 'profile';
    UPDATE applications SET method = 'prefilled' WHERE method = 'resume';
    UPDATE applications SET cv_choice = method WHERE cv_choice IS NULL AND method IS NOT NULL;
  `);

  await pgm.db.query(`
    DO $$
    DECLARE
      method_constraint text;
    BEGIN
      SELECT c.conname INTO method_constraint
      FROM pg_constraint c
      JOIN pg_class t ON c.conrelid = t.oid
      WHERE t.relname = 'applications'
        AND c.contype = 'c'
        AND EXISTS (
          SELECT 1 FROM pg_attribute a
          WHERE a.attrelid = t.oid
            AND a.attnum = ANY(c.conkey)
            AND a.attname = 'method'
        );
      IF method_constraint IS NOT NULL THEN
        EXECUTE format('ALTER TABLE applications DROP CONSTRAINT %I', method_constraint);
      END IF;
    END;
    $$;

    ALTER TABLE applications
      ADD CONSTRAINT applications_method_check CHECK (method IN ('written', 'prefilled'));

    CREATE INDEX IF NOT EXISTS applications_cv_choice_idx ON applications (cv_choice);
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    DROP INDEX IF EXISTS applications_cv_choice_idx;

    ALTER TABLE applications
      DROP CONSTRAINT IF EXISTS applications_method_check;

    ALTER TABLE applications
      ADD CONSTRAINT applications_method_check CHECK (method IN ('profile', 'resume'));

    UPDATE applications SET method = 'profile' WHERE method = 'written';
    UPDATE applications SET method = 'resume' WHERE method = 'prefilled';

    ALTER TABLE applications
      DROP COLUMN IF EXISTS cv_choice,
      DROP COLUMN IF EXISTS cv_content,
      DROP COLUMN IF EXISTS additional_resume_storage_key;
  `);
};