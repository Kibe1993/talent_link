exports.up = async (pgm) => {
  await pgm.db.query(`
    CREATE TABLE search_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        employer_id uuid NOT NULL REFERENCES employer_profiles (id) ON DELETE CASCADE,
        query text NOT NULL,
        filters jsonb NOT NULL DEFAULT '{}',
        result_count integer NOT NULL DEFAULT 0,
        searched_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX idx_search_events_employer_time ON search_events (employer_id, searched_at DESC);
    CREATE INDEX idx_search_events_time ON search_events (searched_at DESC);
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`DROP TABLE IF EXISTS search_events;`);
};