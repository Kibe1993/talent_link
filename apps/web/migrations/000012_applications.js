exports.up = async (pgm) => {
  await pgm.db.query(`
    CREATE TABLE applications (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        candidate_id uuid NOT NULL REFERENCES candidate_profiles (id) ON DELETE CASCADE,
        employer_id uuid NOT NULL REFERENCES employer_profiles (id) ON DELETE CASCADE,
        job_id uuid NOT NULL REFERENCES jobs (id) ON DELETE CASCADE,
        status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'declined', 'withdrawn')),
        message text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (candidate_id, job_id)
    );

    CREATE INDEX applications_candidate_idx ON applications (candidate_id);
    CREATE INDEX applications_employer_idx ON applications (employer_id);
    CREATE INDEX applications_job_idx ON applications (job_id);
    CREATE INDEX applications_employer_status_idx ON applications (employer_id, status);
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`DROP TABLE IF EXISTS applications;`);
};