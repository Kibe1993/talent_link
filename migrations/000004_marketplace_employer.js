exports.up = async (pgm) => {
  await pgm.db.query(`
    CREATE TABLE employer_profiles (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
        county_id uuid REFERENCES counties (id),
        industry_id uuid REFERENCES industries (id),

        organization text NOT NULL,
        about text NOT NULL DEFAULT '',
        business_email text NOT NULL UNIQUE,
        contact_name text NOT NULL DEFAULT '',
        contact_title text NOT NULL DEFAULT '',
        contact_phone text NOT NULL DEFAULT '',
        business_location text NOT NULL DEFAULT '',
        website text NOT NULL DEFAULT '',
        logo_storage_key text,

        account_status text NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'suspended', 'deleted')),
        details jsonb,

        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX employer_profiles_user_id_idx ON employer_profiles (user_id);
    CREATE INDEX employer_profiles_industry_idx ON employer_profiles (industry_id);
    CREATE INDEX employer_profiles_county_idx ON employer_profiles (county_id);

    CREATE TABLE saved_candidates (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        employer_id uuid NOT NULL REFERENCES employer_profiles (id) ON DELETE CASCADE,
        candidate_id uuid NOT NULL REFERENCES candidate_profiles (id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (employer_id, candidate_id)
    );

    CREATE INDEX saved_candidates_employer_idx ON saved_candidates (employer_id);
    CREATE INDEX saved_candidates_candidate_idx ON saved_candidates (candidate_id);

    CREATE TABLE entitlements (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        employer_id uuid NOT NULL REFERENCES employer_profiles (id) ON DELETE CASCADE,
        package_id uuid,
        payment_id uuid UNIQUE,
        amount_cents integer NOT NULL DEFAULT 0,
        currency text NOT NULL DEFAULT 'KES',
        status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'expired', 'exhausted', 'revoked')),
        unlocks_used integer NOT NULL DEFAULT 0,
        unlock_limit integer NOT NULL DEFAULT 0,
        starts_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX entitlements_employer_idx ON entitlements (employer_id);
    CREATE INDEX entitlements_status_idx ON entitlements (employer_id, status);

    CREATE TABLE unlocked_contacts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        employer_id uuid NOT NULL REFERENCES employer_profiles (id) ON DELETE CASCADE,
        candidate_id uuid NOT NULL REFERENCES candidate_profiles (id) ON DELETE CASCADE,
        entitlement_id uuid NOT NULL REFERENCES entitlements (id) ON DELETE CASCADE,
        unlocked_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (employer_id, candidate_id)
    );

    CREATE INDEX unlocked_contacts_employer_idx ON unlocked_contacts (employer_id);
    CREATE INDEX unlocked_contacts_candidate_idx ON unlocked_contacts (candidate_id);

    CREATE TABLE profile_views (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        candidate_id uuid NOT NULL REFERENCES candidate_profiles (id) ON DELETE CASCADE,
        viewer_id uuid REFERENCES users (id) ON DELETE SET NULL,
        viewer_role text NOT NULL CHECK (viewer_role IN ('employer', 'candidate', 'admin', 'anonymous')),
        viewed_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX profile_views_candidate_idx ON profile_views (candidate_id);
    CREATE INDEX profile_views_viewed_at_idx ON profile_views (viewed_at);
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    DROP TABLE profile_views;
    DROP TABLE unlocked_contacts;
    DROP TABLE entitlements;
    DROP TABLE saved_candidates;
    DROP TABLE employer_profiles;
  `);
};