exports.up = async (pgm) => {
  await pgm.db.query(`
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

    CREATE INDEX occupations_industry_id_idx ON occupations (industry_id);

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
        availability text NOT NULL DEFAULT 'full-time' CHECK (availability IN ('full-time', 'part-time', 'contract', 'casual', 'internship')),
        rate_label text NOT NULL DEFAULT '',
        bio text NOT NULL DEFAULT '',
        skills text[] NOT NULL DEFAULT '{}',
        phone text NOT NULL DEFAULT '',
        email text NOT NULL DEFAULT '',

        profile_status text NOT NULL DEFAULT 'draft' CHECK (profile_status IN ('draft', 'published', 'pending-verification', 'verified', 'requires-attention', 'hidden-inactivity')),
        visibility text NOT NULL DEFAULT 'visible' CHECK (visibility IN ('visible', 'hidden')),
        verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('unverified', 'pending', 'verified', 'rejected')),
        premium_category text NOT NULL DEFAULT 'none' CHECK (premium_category IN ('none', 'bronze', 'silver', 'gold')),
        profile_completion integer NOT NULL DEFAULT 0 CHECK (profile_completion >= 0 AND profile_completion <= 100),

        details jsonb,
        last_updated_at timestamptz NOT NULL DEFAULT now(),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),

        search_tsv tsvector
    );

    CREATE INDEX candidate_profiles_user_id_idx ON candidate_profiles (user_id);
    CREATE INDEX candidate_profiles_search_tsv_idx ON candidate_profiles USING GIN (search_tsv);
    CREATE INDEX candidate_profiles_active_idx ON candidate_profiles (id)
        WHERE profile_status = 'published' AND visibility = 'visible';
    CREATE INDEX candidate_profiles_county_idx ON candidate_profiles (county_id);
  `);

  await pgm.db.query(`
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
  `);

  await pgm.db.query(`
    CREATE TRIGGER candidate_profiles_search_tsv_trigger
        BEFORE INSERT OR UPDATE ON candidate_profiles
        FOR EACH ROW EXECUTE FUNCTION candidate_profiles_search_tsv_tg();

    CREATE INDEX candidate_profiles_industry_idx ON candidate_profiles (industry_id);

    CREATE TABLE candidate_documents (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        candidate_profile_id uuid NOT NULL REFERENCES candidate_profiles (id) ON DELETE CASCADE,
        kind text NOT NULL CHECK (kind IN ('cv', 'certificate', 'portfolio', 'national-id', 'photo')),
        storage_key text NOT NULL,
        original_filename text,
        mime_type text NOT NULL,
        size_bytes integer NOT NULL,
        acl text NOT NULL DEFAULT 'private' CHECK (acl IN ('private', 'admin-only', 'public-read')),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX candidate_documents_candidate_idx ON candidate_documents (candidate_profile_id);
    CREATE INDEX candidate_documents_kind_idx ON candidate_documents (candidate_profile_id, kind);

    CREATE TABLE candidate_videos (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        candidate_profile_id uuid NOT NULL REFERENCES candidate_profiles (id) ON DELETE CASCADE,
        kind text NOT NULL CHECK (kind IN ('video-general', 'video-guided')),
        storage_key text NOT NULL,
        language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'sw')),
        duration_seconds integer,
        size_bytes integer NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX candidate_videos_candidate_idx ON candidate_videos (candidate_profile_id);

    CREATE TABLE candidate_drafts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        step integer NOT NULL CHECK (step >= 1 AND step <= 8),
        data jsonb NOT NULL DEFAULT '{}',
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (user_id, step)
    );

    CREATE INDEX candidate_drafts_user_id_idx ON candidate_drafts (user_id);

    CREATE TABLE legacy_id_map (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        legacy_id text NOT NULL,
        legacy_table text NOT NULL,
        new_id uuid NOT NULL,
        new_table text NOT NULL,
        migrated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (legacy_id, legacy_table)
    );

    INSERT INTO industries (slug, name) VALUES
        ('artisans', 'Artisans'),
        ('professionals', 'Professionals'),
        ('informal', 'Informal Laborers'),
        ('side', 'Side Services');

    INSERT INTO occupations (industry_id, slug, name) VALUES
        ((SELECT id FROM industries WHERE slug = 'artisans'), 'electricians', 'Electricians'),
        ((SELECT id FROM industries WHERE slug = 'artisans'), 'plumbers', 'Plumbers'),
        ((SELECT id FROM industries WHERE slug = 'artisans'), 'carpenters', 'Carpenters'),
        ((SELECT id FROM industries WHERE slug = 'artisans'), 'mechanics', 'Mechanics'),
        ((SELECT id FROM industries WHERE slug = 'professionals'), 'engineers', 'Engineers'),
        ((SELECT id FROM industries WHERE slug = 'professionals'), 'doctors', 'Doctors'),
        ((SELECT id FROM industries WHERE slug = 'professionals'), 'accountants', 'Accountants'),
        ((SELECT id FROM industries WHERE slug = 'professionals'), 'architects', 'Architects'),
        ((SELECT id FROM industries WHERE slug = 'informal'), 'house-managers', 'House Managers'),
        ((SELECT id FROM industries WHERE slug = 'informal'), 'shamba-helps', 'Shamba Helps'),
        ((SELECT id FROM industries WHERE slug = 'informal'), 'watchmen', 'Watchmen'),
        ((SELECT id FROM industries WHERE slug = 'informal'), 'cleaners', 'Cleaners'),
        ((SELECT id FROM industries WHERE slug = 'side'), 'drivers', 'Drivers'),
        ((SELECT id FROM industries WHERE slug = 'side'), 'photographers', 'Photographers'),
        ((SELECT id FROM industries WHERE slug = 'side'), 'caterers', 'Caterers'),
        ((SELECT id FROM industries WHERE slug = 'side'), 'event-planners', 'Event Planners');
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    DROP TABLE legacy_id_map;
    DROP TABLE candidate_drafts;
    DROP TABLE candidate_videos;
    DROP TABLE candidate_documents;
    DROP TRIGGER IF EXISTS candidate_profiles_search_tsv_trigger ON candidate_profiles;
    DROP FUNCTION IF EXISTS candidate_profiles_search_tsv_tg();
    DROP TABLE candidate_profiles;
    DROP TABLE occupations;
    DROP TABLE industries;
  `);
};