-- name: GetPackageByID :one
SELECT * FROM packages WHERE id = $1;

-- name: ListActivePackages :many
SELECT * FROM packages WHERE active = true ORDER BY package_type, price_cents;

-- name: ListPackagesByType :many
SELECT * FROM packages WHERE package_type = $1 AND active = true ORDER BY price_cents;

-- name: CreatePackage :one
INSERT INTO packages (name, description, price_cents, currency, access_duration_days, contact_unlock_limit, permitted_features, package_type, active)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
RETURNING *;

-- name: UpdatePackage :one
UPDATE packages
SET name = $2, description = $3, price_cents = $4, access_duration_days = $5,
    contact_unlock_limit = $6, permitted_features = $7, active = $8, updated_at = now()
WHERE id = $1
RETURNING *;

-- name: DeactivatePackage :exec
UPDATE packages SET active = false, updated_at = now() WHERE id = $1;

-- name: CreatePayment :one
INSERT INTO payments (employer_id, package_id, provider, provider_ref, status, amount_cents, currency, phone)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
RETURNING *;

-- name: GetPaymentByProviderRef :one
SELECT * FROM payments WHERE provider_ref = $1;

-- name: GetPaymentByID :one
SELECT * FROM payments WHERE id = $1;

-- name: SettlePayment :one
UPDATE payments
SET status = $2, paid_at = $3, updated_at = now()
WHERE id = $1 AND status = 'pending'
RETURNING *;

-- name: ListEmployerPayments :many
SELECT p.*, pkg.name AS package_name
FROM payments p
JOIN packages pkg ON p.package_id = pkg.id
WHERE p.employer_id = $1
ORDER BY p.created_at DESC;

-- name: CreateScreeningPayment :one
INSERT INTO screening_payments (candidate_id, package_id, provider, provider_ref, status, amount_cents, currency, phone)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
RETURNING *;

-- name: GetScreeningPaymentByProviderRef :one
SELECT * FROM screening_payments WHERE provider_ref = $1;

-- name: SettleScreeningPayment :one
UPDATE screening_payments
SET status = $2, paid_at = $3, updated_at = now()
WHERE id = $1 AND status = 'pending'
RETURNING *;

-- name: CreateEntitlement :one
INSERT INTO entitlements (employer_id, package_id, payment_id, amount_cents, currency, status, unlock_limit, starts_at, expires_at)
VALUES ($1, $2, $3, $4, $5, 'active', $6, now(), now() + make_interval(days => $7))
ON CONFLICT (payment_id) DO NOTHING
RETURNING *;

-- name: GetActiveEntitlement :one
SELECT * FROM entitlements
WHERE employer_id = $1 AND status = 'active' AND expires_at > now()
ORDER BY expires_at DESC
LIMIT 1;

-- name: IncrementUnlocksUsed :one
UPDATE entitlements
SET unlocks_used = unlocks_used + 1, updated_at = now()
WHERE id = $1 AND unlocks_used < unlock_limit
RETURNING *;

-- name: CreateUnlockedContact :one
INSERT INTO unlocked_contacts (employer_id, candidate_id, entitlement_id)
VALUES ($1, $2, $3)
ON CONFLICT (employer_id, candidate_id) DO NOTHING
RETURNING *;