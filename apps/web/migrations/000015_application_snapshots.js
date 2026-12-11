exports.up = async (pgm) => {
  await pgm.db.query(`
    ALTER TABLE applications
      ADD COLUMN IF NOT EXISTS method text CHECK (method IN ('profile', 'resume')),
      ADD COLUMN IF NOT EXISTS structured_data jsonb,
      ADD COLUMN IF NOT EXISTS snapshot jsonb,
      ADD COLUMN IF NOT EXISTS resume_storage_key text,
      ADD COLUMN IF NOT EXISTS application_reference text;

    CREATE INDEX IF NOT EXISTS applications_method_idx ON applications (method);
    CREATE INDEX IF NOT EXISTS applications_reference_idx ON applications (application_reference);
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    DROP INDEX IF EXISTS applications_method_idx;
    DROP INDEX IF EXISTS applications_reference_idx;

    ALTER TABLE applications
      DROP COLUMN IF EXISTS method,
      DROP COLUMN IF EXISTS structured_data,
      DROP COLUMN IF EXISTS snapshot,
      DROP COLUMN IF EXISTS resume_storage_key,
      DROP COLUMN IF EXISTS application_reference;
  `);
};