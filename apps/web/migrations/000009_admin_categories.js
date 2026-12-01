exports.up = async (pgm) => {
  await pgm.db.query(`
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

    CREATE INDEX categories_type_active_idx ON categories (type) WHERE active = true AND deleted_at IS NULL;
    CREATE INDEX categories_active_idx ON categories (active) WHERE deleted_at IS NULL;

    ALTER TABLE packages ADD COLUMN deleted_at timestamptz;
    CREATE INDEX packages_admin_list_idx ON packages (deleted_at);

    INSERT INTO categories (name, type)
    SELECT name, 'industry' FROM industries
    ON CONFLICT (name, type) DO NOTHING;

    INSERT INTO categories (name, type)
    SELECT name, 'occupation' FROM occupations
    ON CONFLICT (name, type) DO NOTHING;
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    DROP INDEX IF EXISTS packages_admin_list_idx;
    ALTER TABLE packages DROP COLUMN IF EXISTS deleted_at;
    DROP TABLE IF EXISTS categories;
  `);
};