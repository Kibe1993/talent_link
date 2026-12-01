exports.up = async (pgm) => {
  await pgm.db.query(`
    CREATE TABLE messages (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        employer_id uuid NOT NULL REFERENCES employer_profiles (id) ON DELETE CASCADE,
        candidate_id uuid NOT NULL REFERENCES candidate_profiles (id) ON DELETE CASCADE,
        sender_role text NOT NULL CHECK (sender_role IN ('employer', 'candidate')),
        subject text NOT NULL CHECK (length(subject) <= 200),
        body text NOT NULL CHECK (length(body) <= 5000),
        read boolean NOT NULL DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX idx_messages_candidate_unread ON messages (candidate_id, read, created_at DESC);
    CREATE INDEX idx_messages_employer_sent ON messages (employer_id, created_at DESC);
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`DROP TABLE IF EXISTS messages;`);
};