exports.up = async (pgm) => {
  await pgm.db.query(`
    CREATE TABLE resume_parse_jobs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        candidate_profile_id uuid NOT NULL REFERENCES candidate_profiles (id) ON DELETE CASCADE,
        storage_key text NOT NULL,
        parse_state text NOT NULL DEFAULT 'pending'
          CHECK (parse_state IN ('pending', 'processing', 'processed', 'failed')),
        parsed_data jsonb,
        error_message text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX resume_parse_jobs_state_created_idx
      ON resume_parse_jobs (parse_state, created_at);
  `);

  try {
    await pgm.db.query(`
      ALTER TABLE resume_parse_jobs ENABLE ROW LEVEL SECURITY;

      CREATE POLICY resume_parse_jobs_candidate_read ON resume_parse_jobs
        FOR SELECT TO authenticated
        USING (
          EXISTS (
            SELECT 1 FROM candidate_profiles cp
            WHERE cp.id = resume_parse_jobs.candidate_profile_id
              AND cp.user_id = auth.uid()
          )
        );
    `);
  } catch {
    // RLS may already be enabled or auth.uid() not available in this context.
  }
};

exports.down = async (pgm) => {
  await pgm.db.query(`DROP TABLE IF EXISTS resume_parse_jobs;`);
};