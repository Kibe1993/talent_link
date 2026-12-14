exports.up = async (pgm) => {
  await pgm.db.query(`
    ALTER EVENT TRIGGER auto_enable_rls_trigger DISABLE;

    CREATE TABLE IF NOT EXISTS candidate_registration_payments (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        candidate_profile_id uuid NOT NULL REFERENCES candidate_profiles (id) ON DELETE CASCADE,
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

    CREATE INDEX IF NOT EXISTS candidate_registration_payments_profile_idx
      ON candidate_registration_payments (candidate_profile_id);
    CREATE INDEX IF NOT EXISTS candidate_registration_payments_status_idx
      ON candidate_registration_payments (candidate_profile_id, status);
    CREATE UNIQUE INDEX IF NOT EXISTS candidate_registration_payments_paid_unique_idx
      ON candidate_registration_payments (candidate_profile_id)
      WHERE status = 'paid';

    ALTER TABLE candidate_registration_payments ENABLE ROW LEVEL SECURITY;

    ALTER EVENT TRIGGER auto_enable_rls_trigger ENABLE;
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    DROP TABLE IF EXISTS candidate_registration_payments;
  `);
};