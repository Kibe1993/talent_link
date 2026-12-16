exports.up = async (pgm) => {
  await pgm.db.query(`
    ALTER TABLE candidate_videos
      ADD COLUMN IF NOT EXISTS parse_state text NOT NULL DEFAULT 'uploaded'
        CHECK (parse_state IN ('uploaded', 'pending', 'pending_upload', 'processing', 'processed', 'failed')),
      ADD COLUMN IF NOT EXISTS upload_authorized_at timestamptz;
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    ALTER TABLE candidate_videos
      DROP COLUMN IF EXISTS upload_authorized_at,
      DROP COLUMN IF EXISTS parse_state;
  `);
};