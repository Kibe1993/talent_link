exports.up = async (pgm) => {
  await pgm.db.query(`
    ALTER TABLE candidate_documents
      ADD COLUMN IF NOT EXISTS cloudinary_public_id text,
      ADD COLUMN IF NOT EXISTS cloudinary_url text,
      ALTER COLUMN storage_key DROP NOT NULL;

    ALTER TABLE candidate_videos
      ADD COLUMN IF NOT EXISTS cloudinary_public_id text,
      ADD COLUMN IF NOT EXISTS cloudinary_url text,
      ALTER COLUMN storage_key DROP NOT NULL;

    ALTER TABLE employer_profiles
      ADD COLUMN IF NOT EXISTS logo_cloudinary_public_id text,
      ADD COLUMN IF NOT EXISTS logo_cloudinary_url text;

    CREATE INDEX IF NOT EXISTS candidate_documents_cloudinary_idx
      ON candidate_documents (cloudinary_public_id)
      WHERE cloudinary_public_id IS NOT NULL;

    CREATE INDEX IF NOT EXISTS candidate_videos_cloudinary_idx
      ON candidate_videos (cloudinary_public_id)
      WHERE cloudinary_public_id IS NOT NULL;
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    DROP INDEX IF EXISTS candidate_documents_cloudinary_idx;
    DROP INDEX IF EXISTS candidate_videos_cloudinary_idx;

    ALTER TABLE candidate_documents
      DROP COLUMN IF EXISTS cloudinary_public_id,
      DROP COLUMN IF EXISTS cloudinary_url;

    ALTER TABLE candidate_videos
      DROP COLUMN IF EXISTS cloudinary_public_id,
      DROP COLUMN IF EXISTS cloudinary_url;

    ALTER TABLE employer_profiles
      DROP COLUMN IF EXISTS logo_cloudinary_public_id,
      DROP COLUMN IF EXISTS logo_cloudinary_url;
  `);
};