CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    clerk_user_id text NOT NULL UNIQUE,
    email text,
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'deleted')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE user_roles (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role text NOT NULL CHECK (role IN ('candidate', 'employer', 'staff', 'admin')),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, role)
);

CREATE INDEX user_roles_user_id_idx ON user_roles (user_id);

CREATE TABLE clerk_webhook_events (
    id text PRIMARY KEY,
    event_type text NOT NULL,
    received_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE counties (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL UNIQUE CHECK (code ~ '^[0-9]{3}$'),
    name text NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE industries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text NOT NULL UNIQUE,
    name text NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE occupations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    industry_id uuid NOT NULL REFERENCES industries (id) ON DELETE CASCADE,
    slug text NOT NULL UNIQUE,
    name text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE candidate_profiles (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
    county_id uuid REFERENCES counties (id),
    industry_id uuid REFERENCES industries (id),
    occupation_id uuid REFERENCES occupations (id),
    name text NOT NULL,
    headline text NOT NULL DEFAULT '',
    field text NOT NULL DEFAULT '',
    qualification text NOT NULL DEFAULT '',
    years integer NOT NULL DEFAULT 0,
    availability text NOT NULL DEFAULT 'full-time',
    rate_label text NOT NULL DEFAULT '',
    bio text NOT NULL DEFAULT '',
    skills text[] NOT NULL DEFAULT '{}',
    phone text NOT NULL DEFAULT '',
    email text NOT NULL DEFAULT '',
    profile_status text NOT NULL DEFAULT 'draft',
    visibility text NOT NULL DEFAULT 'visible',
    verification_status text NOT NULL DEFAULT 'unverified',
    premium_category text NOT NULL DEFAULT 'none',
    profile_completion integer NOT NULL DEFAULT 0,
    details jsonb,
    last_updated_at timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    search_tsv tsvector
);

CREATE INDEX candidate_profiles_search_tsv_idx ON candidate_profiles USING GIN (search_tsv);

CREATE FUNCTION candidate_profiles_search_tsv_tg() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.search_tsv :=
        setweight(to_tsvector('english', coalesce(NEW.name, '')), 'A') ||
        setweight(to_tsvector('english', coalesce(NEW.headline, '')), 'B') ||
        setweight(to_tsvector('english', coalesce(NEW.field, '')), 'C') ||
        setweight(to_tsvector('english', coalesce(array_to_string(NEW.skills, ' '), '')), 'C');
    RETURN NEW;
END;
$$;

CREATE TRIGGER candidate_profiles_search_tsv_trigger
    BEFORE INSERT OR UPDATE ON candidate_profiles
    FOR EACH ROW EXECUTE FUNCTION candidate_profiles_search_tsv_tg();

CREATE TABLE candidate_documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_profile_id uuid NOT NULL REFERENCES candidate_profiles (id) ON DELETE CASCADE,
    kind text NOT NULL,
    storage_key text NOT NULL,
    original_filename text,
    mime_type text NOT NULL,
    size_bytes integer NOT NULL,
    acl text NOT NULL DEFAULT 'private',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE candidate_videos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_profile_id uuid NOT NULL REFERENCES candidate_profiles (id) ON DELETE CASCADE,
    kind text NOT NULL,
    storage_key text NOT NULL,
    language text NOT NULL DEFAULT 'en',
    duration_seconds integer,
    size_bytes integer NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE candidate_drafts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    step integer NOT NULL,
    data jsonb NOT NULL DEFAULT '{}',
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, step)
);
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

CREATE TABLE saved_candidates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    employer_id uuid NOT NULL REFERENCES employer_profiles (id) ON DELETE CASCADE,
    candidate_id uuid NOT NULL REFERENCES candidate_profiles (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (employer_id, candidate_id)
);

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

CREATE TABLE unlocked_contacts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    employer_id uuid NOT NULL REFERENCES employer_profiles (id) ON DELETE CASCADE,
    candidate_id uuid NOT NULL REFERENCES candidate_profiles (id) ON DELETE CASCADE,
    entitlement_id uuid NOT NULL REFERENCES entitlements (id) ON DELETE CASCADE,
    unlocked_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (employer_id, candidate_id)
);

CREATE TABLE profile_views (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id uuid NOT NULL REFERENCES candidate_profiles (id) ON DELETE CASCADE,
    viewer_id uuid REFERENCES users (id) ON DELETE SET NULL,
    viewer_role text NOT NULL CHECK (viewer_role IN ('employer', 'candidate', 'admin', 'anonymous')),
    viewed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE packages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL UNIQUE,
    description text NOT NULL DEFAULT '',
    price_cents integer NOT NULL CHECK (price_cents > 0),
    currency text NOT NULL DEFAULT 'KES',
    access_duration_days integer NOT NULL CHECK (access_duration_days > 0),
    contact_unlock_limit integer NOT NULL DEFAULT -1,
    permitted_features text[] NOT NULL DEFAULT '{}',
    package_type text NOT NULL CHECK (package_type IN ('employer-access', 'candidate-screening')),
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz
);

CREATE TABLE payments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    employer_id uuid NOT NULL REFERENCES employer_profiles (id) ON DELETE CASCADE,
    package_id uuid NOT NULL REFERENCES packages (id),
    provider text NOT NULL CHECK (provider IN ('mpesa', 'paypal')),
    provider_ref text NOT NULL UNIQUE,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'refunded')),
    amount_cents integer NOT NULL CHECK (amount_cents >= 0),
    currency text NOT NULL DEFAULT 'KES',
    phone text,
    paid_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE screening_payments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id uuid NOT NULL REFERENCES candidate_profiles (id) ON DELETE CASCADE,
    package_id uuid NOT NULL REFERENCES packages (id),
    provider text NOT NULL CHECK (provider IN ('mpesa', 'paypal')),
    provider_ref text NOT NULL UNIQUE,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'refunded')),
    amount_cents integer NOT NULL CHECK (amount_cents >= 0),
    currency text NOT NULL DEFAULT 'KES',
    phone text,
    paid_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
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

CREATE TABLE verification_screening_records (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    verification_id uuid NOT NULL REFERENCES verifications (id) ON DELETE CASCADE,
    check_type text NOT NULL CHECK (check_type IN ('former-employer-contact', 'reference-check', 'document-authentication', 'in-person-interview', 'skills-assessment')),
    outcome text NOT NULL CHECK (outcome IN ('passed', 'failed', 'inconclusive')),
    notes text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    action_type text NOT NULL,
    entity_type text NOT NULL,
    entity_id uuid,
    details jsonb NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now()
);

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
CREATE TABLE categories (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    type text NOT NULL CHECK (type IN ('industry', 'occupation', 'skill')),
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz,
    UNIQUE (name, type)
);
