exports.up = async (pgm) => {
  await pgm.db.query(`
    CREATE TABLE verifications (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        candidate_id uuid NOT NULL REFERENCES candidate_profiles (id) ON DELETE CASCADE,
        document_type text NOT NULL CHECK (document_type IN ('national-id', 'kra-pin', 'business-registration', 'professional-certificate', 'trade-certificate', 'driving-license')),
        status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'additional-info')),
        reviewer_id uuid REFERENCES users (id) ON DELETE SET NULL,
        review_date timestamptz,
        review_notes text NOT NULL DEFAULT '',
        premium_category_awarded text CHECK (premium_category_awarded IN ('bronze', 'silver', 'gold')),
        storage_key text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX verifications_candidate_idx ON verifications (candidate_id);
    CREATE INDEX verifications_status_idx ON verifications (status);
    CREATE INDEX verifications_pending_idx ON verifications (status) WHERE status = 'pending';

    CREATE TABLE verification_screening_records (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        verification_id uuid NOT NULL REFERENCES verifications (id) ON DELETE CASCADE,
        check_type text NOT NULL CHECK (check_type IN ('former-employer-contact', 'reference-check', 'document-authentication', 'in-person-interview', 'skills-assessment')),
        outcome text NOT NULL CHECK (outcome IN ('passed', 'failed', 'inconclusive')),
        notes text NOT NULL DEFAULT '',
        created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX verification_screening_verification_idx ON verification_screening_records (verification_id);

    CREATE TABLE audit_log (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        admin_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
        action_type text NOT NULL,
        entity_type text NOT NULL,
        entity_id uuid,
        details jsonb NOT NULL DEFAULT '{}',
        created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX audit_log_admin_idx ON audit_log (admin_id);
    CREATE INDEX audit_log_entity_idx ON audit_log (entity_type, entity_id);
    CREATE INDEX audit_log_created_idx ON audit_log (created_at DESC);

    REVOKE UPDATE, DELETE ON audit_log FROM PUBLIC;

    CREATE TABLE notifications (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        recipient_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        type text NOT NULL,
        title text NOT NULL DEFAULT '',
        body text NOT NULL DEFAULT '',
        read boolean NOT NULL DEFAULT false,
        entity_type text,
        entity_id uuid,
        created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX notifications_recipient_idx ON notifications (recipient_id, read);
    CREATE INDEX notifications_unread_idx ON notifications (recipient_id) WHERE read = false;
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    DROP TABLE notifications;
    DROP TABLE audit_log;
    DROP TABLE verification_screening_records;
    DROP TABLE verifications;
  `);
};