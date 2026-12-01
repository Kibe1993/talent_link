exports.up = async (pgm) => {
  await pgm.db.query(`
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
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    DROP TABLE clerk_webhook_events;
    DROP TABLE user_roles;
    DROP TABLE users;
  `);
};