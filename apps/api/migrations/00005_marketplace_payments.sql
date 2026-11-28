-- +goose Up
-- Packages, payments, and screening payments schema (spec §6.3, §6.4, §5.8; design §2.3.2).
-- R13: NO recurring column — one-time payments only.
-- R2: provider_ref UNIQUE for idempotency.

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
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX packages_type_active_idx ON packages (package_type) WHERE active = true;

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

CREATE INDEX payments_employer_idx ON payments (employer_id);
CREATE INDEX payments_status_idx ON payments (employer_id, status);
CREATE INDEX payments_provider_ref_idx ON payments (provider_ref);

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

CREATE INDEX screening_payments_candidate_idx ON screening_payments (candidate_id);
CREATE INDEX screening_payments_status_idx ON screening_payments (candidate_id, status);

-- Add FKs from entitlements to packages and payments (deferred from migration 00004).
ALTER TABLE entitlements
    ADD CONSTRAINT entitlements_package_id_fk FOREIGN KEY (package_id) REFERENCES packages (id),
    ADD CONSTRAINT entitlements_payment_id_fk FOREIGN KEY (payment_id) REFERENCES payments (id) ON DELETE SET NULL;

-- Seed default employer-access packages from current env fallback values.
-- Monthly Access: 4999 KES, 30 days, unlimited contact unlocks.
INSERT INTO packages (name, description, price_cents, access_duration_days, contact_unlock_limit, permitted_features, package_type)
VALUES (
    'Monthly Access',
    'Full marketplace access for 30 days. One-time payment.',
    499900,
    30,
    -1,
    ARRAY['Full candidate profile access', 'Unlimited contact unlocks', 'Saved candidate lists', 'Job posting'],
    'employer-access'
);

-- Annual Access: 39999 KES, 365 days, unlimited contact unlocks, priority support.
INSERT INTO packages (name, description, price_cents, access_duration_days, contact_unlock_limit, permitted_features, package_type)
VALUES (
    'Annual Access',
    'Full marketplace access for 365 days. One-time payment. Best value.',
    3999900,
    365,
    -1,
    ARRAY['Full candidate profile access', 'Unlimited contact unlocks', 'Saved candidate lists', 'Job posting', 'Priority support'],
    'employer-access'
);

-- +goose Down

DROP TABLE screening_payments;
DROP TABLE payments;
DROP TABLE packages;

ALTER TABLE entitlements
    DROP CONSTRAINT IF EXISTS entitlements_payment_id_fk,
    DROP CONSTRAINT IF EXISTS entitlements_package_id_fk;