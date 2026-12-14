exports.up = async (pgm) => {
  await pgm.db.query(`
    DO $$
    DECLARE
      videos_kind_constraint text;
      videos_language_constraint text;
      packages_type_constraint text;
      packages_duration_constraint text;
    BEGIN
      SELECT c.conname INTO videos_kind_constraint
      FROM pg_constraint c
      JOIN pg_class t ON c.conrelid = t.oid
      WHERE t.relname = 'candidate_videos'
        AND c.contype = 'c'
        AND EXISTS (
          SELECT 1 FROM pg_attribute a
          WHERE a.attrelid = t.oid
            AND a.attnum = ANY(c.conkey)
            AND a.attname = 'kind'
        );
      IF videos_kind_constraint IS NOT NULL THEN
        EXECUTE format('ALTER TABLE candidate_videos DROP CONSTRAINT %I', videos_kind_constraint);
      END IF;

      SELECT c.conname INTO videos_language_constraint
      FROM pg_constraint c
      JOIN pg_class t ON c.conrelid = t.oid
      WHERE t.relname = 'candidate_videos'
        AND c.contype = 'c'
        AND EXISTS (
          SELECT 1 FROM pg_attribute a
          WHERE a.attrelid = t.oid
            AND a.attnum = ANY(c.conkey)
            AND a.attname = 'language'
        );
      IF videos_language_constraint IS NOT NULL THEN
        EXECUTE format('ALTER TABLE candidate_videos DROP CONSTRAINT %I', videos_language_constraint);
      END IF;

      SELECT c.conname INTO packages_type_constraint
      FROM pg_constraint c
      JOIN pg_class t ON c.conrelid = t.oid
      WHERE t.relname = 'packages'
        AND c.contype = 'c'
        AND EXISTS (
          SELECT 1 FROM pg_attribute a
          WHERE a.attrelid = t.oid
            AND a.attnum = ANY(c.conkey)
            AND a.attname = 'package_type'
        );
      IF packages_type_constraint IS NOT NULL THEN
        EXECUTE format('ALTER TABLE packages DROP CONSTRAINT %I', packages_type_constraint);
      END IF;

      SELECT c.conname INTO packages_duration_constraint
      FROM pg_constraint c
      JOIN pg_class t ON c.conrelid = t.oid
      WHERE t.relname = 'packages'
        AND c.contype = 'c'
        AND EXISTS (
          SELECT 1 FROM pg_attribute a
          WHERE a.attrelid = t.oid
            AND a.attnum = ANY(c.conkey)
            AND a.attname = 'access_duration_days'
        );
      IF packages_duration_constraint IS NOT NULL THEN
        EXECUTE format('ALTER TABLE packages DROP CONSTRAINT %I', packages_duration_constraint);
      END IF;
    END;
    $$;
  `);

  await pgm.db.query(`
    UPDATE candidate_videos SET kind = 'general' WHERE kind = 'video-general';
    UPDATE candidate_videos SET kind = 'guided' WHERE kind = 'video-guided';
    UPDATE candidate_videos SET language = 'english' WHERE language = 'en';
    UPDATE candidate_videos SET language = 'kiswahili' WHERE language = 'sw';
  `);

  await pgm.db.query(`
    ALTER TABLE candidate_videos
      ADD CONSTRAINT candidate_videos_kind_check CHECK (kind IN ('general', 'guided')),
      ADD CONSTRAINT candidate_videos_language_check CHECK (language IN ('english', 'kiswahili'));

    ALTER TABLE packages
      ADD CONSTRAINT packages_package_type_check
        CHECK (package_type IN ('employer-access', 'candidate-screening', 'candidate-publication')),
      ADD CONSTRAINT packages_access_duration_days_check
        CHECK (access_duration_days >= 0);
  `);

  await pgm.db.query(`
    ALTER EVENT TRIGGER auto_enable_rls_trigger DISABLE;

    CREATE TABLE IF NOT EXISTS candidate_publication_payments (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        candidate_profile_id uuid NOT NULL REFERENCES candidate_profiles (id) ON DELETE CASCADE,
        package_id uuid REFERENCES packages (id),
        provider text NOT NULL CHECK (provider IN ('mpesa', 'paypal')),
        provider_ref text NOT NULL UNIQUE,
        status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed')),
        amount_cents integer NOT NULL CHECK (amount_cents > 0),
        currency text NOT NULL DEFAULT 'KES',
        phone text,
        checkout_url text,
        paid_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS candidate_publication_payments_profile_idx
      ON candidate_publication_payments (candidate_profile_id);
    CREATE INDEX IF NOT EXISTS candidate_publication_payments_status_idx
      ON candidate_publication_payments (candidate_profile_id, status);
    CREATE INDEX IF NOT EXISTS candidate_publication_payments_provider_ref_idx
      ON candidate_publication_payments (provider_ref);

    ALTER TABLE candidate_publication_payments ENABLE ROW LEVEL SECURITY;

    ALTER TABLE candidate_profiles
      ADD COLUMN IF NOT EXISTS publication_payment_id uuid
        REFERENCES candidate_publication_payments (id) ON DELETE SET NULL;

    ALTER EVENT TRIGGER auto_enable_rls_trigger ENABLE;
  `);

  await pgm.db.query(`
    INSERT INTO packages (name, description, price_cents, access_duration_days, contact_unlock_limit, permitted_features, package_type)
    SELECT 'Candidate Publication',
           'One-time publication fee for candidate profile visibility',
           50000,
           0,
           0,
           ARRAY['Profile publication'],
           'candidate-publication'
    WHERE NOT EXISTS (
      SELECT 1 FROM packages WHERE package_type = 'candidate-publication'
    );
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    ALTER TABLE candidate_profiles
      DROP COLUMN IF EXISTS publication_payment_id;

    DROP TABLE IF EXISTS candidate_publication_payments;

    DELETE FROM packages WHERE package_type = 'candidate-publication';

    ALTER TABLE packages
      DROP CONSTRAINT IF EXISTS packages_access_duration_days_check,
      DROP CONSTRAINT IF EXISTS packages_package_type_check;

    ALTER TABLE packages
      ADD CONSTRAINT packages_package_type_check
        CHECK (package_type IN ('employer-access', 'candidate-screening')),
      ADD CONSTRAINT packages_access_duration_days_check
        CHECK (access_duration_days > 0);

    ALTER TABLE candidate_videos
      DROP CONSTRAINT IF EXISTS candidate_videos_language_check,
      DROP CONSTRAINT IF EXISTS candidate_videos_kind_check;

    ALTER TABLE candidate_videos
      ADD CONSTRAINT candidate_videos_kind_check CHECK (kind IN ('video-general', 'video-guided')),
      ADD CONSTRAINT candidate_videos_language_check CHECK (language IN ('en', 'sw'));
  `);
};