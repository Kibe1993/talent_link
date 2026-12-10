exports.up = async (pgm) => {
  await pgm.db.query(`
    CREATE TABLE jobs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        employer_id uuid NOT NULL REFERENCES employer_profiles (id) ON DELETE CASCADE,
        title text NOT NULL,
        description text,
        skills text[],
        employment_type text,
        experience_min_years int,
        county_id uuid REFERENCES counties (id),
        application_deadline date,
        status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed', 'draft')),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX jobs_employer_idx ON jobs (employer_id);
    CREATE INDEX jobs_employer_status_idx ON jobs (employer_id, status);
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`DROP TABLE IF EXISTS jobs;`);
};