exports.up = async (pgm) => {
  await pgm.db.query(`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'employer_profiles'::regclass
          AND contype = 'c'
          AND conname = 'employer_profiles_account_status_check'
      ) THEN
        ALTER TABLE employer_profiles DROP CONSTRAINT employer_profiles_account_status_check;
      END IF;
    END $$;

    ALTER TABLE employer_profiles
      ADD CONSTRAINT employer_profiles_account_status_check
      CHECK (account_status IN ('pending', 'active', 'suspended', 'deleted'));

    ALTER TABLE verifications
      ADD COLUMN subject_type text NOT NULL DEFAULT 'candidate'
      CHECK (subject_type IN ('candidate', 'employer'));

    ALTER TABLE verifications
      ADD COLUMN employer_id uuid REFERENCES employer_profiles (id) ON DELETE CASCADE;

    ALTER TABLE verifications ALTER COLUMN candidate_id DROP NOT NULL;
    ALTER TABLE verifications ALTER COLUMN document_type DROP NOT NULL;

    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'verifications'::regclass
          AND contype = 'c'
          AND conname = 'verifications_document_type_check'
      ) THEN
        ALTER TABLE verifications DROP CONSTRAINT verifications_document_type_check;
      END IF;
    END $$;

    ALTER TABLE verifications
      ADD CONSTRAINT verifications_document_type_check
      CHECK (document_type IS NULL OR document_type IN ('national-id', 'kra-pin', 'business-registration', 'professional-certificate', 'trade-certificate', 'driving-license'));

    ALTER TABLE verifications
      ADD CONSTRAINT verifications_subject_exclusivity_check
      CHECK (
        (candidate_id IS NOT NULL AND employer_id IS NULL AND subject_type = 'candidate')
        OR
        (candidate_id IS NULL AND employer_id IS NOT NULL AND subject_type = 'employer')
      );

    CREATE INDEX verifications_employer_idx ON verifications (employer_id);
    CREATE INDEX verifications_employer_pending_idx ON verifications (employer_id) WHERE status = 'pending';

    INSERT INTO verifications (subject_type, employer_id, document_type, status, review_date, review_notes)
    SELECT
      'employer',
      ep.id,
      NULL,
      'approved',
      now(),
      'Pre-existing verified employer (migration backfill)'
    FROM employer_profiles ep
    WHERE ep.account_status = 'active'
      AND NOT EXISTS (
        SELECT 1 FROM verifications v
        WHERE v.employer_id = ep.id AND v.status = 'approved'
      );
  `);
};