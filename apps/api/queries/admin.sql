-- name: AdminCountCandidates :one
SELECT count(*)::bigint FROM users u
JOIN user_roles ur ON ur.user_id = u.id
WHERE ur.role = 'candidate' AND u.status != 'deleted';

-- name: AdminCountEmployers :one
SELECT count(*)::bigint FROM users u
JOIN user_roles ur ON ur.user_id = u.id
WHERE ur.role = 'employer' AND u.status != 'deleted';

-- name: AdminCountPendingVerifications :one
SELECT count(*)::bigint FROM verifications WHERE status = 'pending';

-- name: AdminCountActivePackages :one
SELECT count(*)::bigint FROM entitlements WHERE status = 'active';

-- name: AdminSumRevenueCents :one
SELECT COALESCE(sum(amount_cents), 0)::bigint FROM payments WHERE status = 'paid';

-- name: AdminListRecentActivity :many
SELECT a.id, a.admin_id, a.action_type, a.entity_type, a.entity_id, a.details, a.created_at, u.email AS admin_email
FROM audit_log a
JOIN users u ON a.admin_id = u.id
ORDER BY a.created_at DESC
LIMIT $1;

-- name: AdminListCandidates :many
SELECT u.id, u.clerk_user_id, u.email, u.status, u.created_at,
       cp.name, cp.headline, cp.verification_status, cp.profile_completion
FROM users u
JOIN user_roles ur ON ur.user_id = u.id
LEFT JOIN candidate_profiles cp ON cp.user_id = u.id
WHERE ur.role = 'candidate' AND u.status != 'deleted'
ORDER BY u.created_at DESC
LIMIT $1 OFFSET $2;

-- name: AdminCountCandidatesFiltered :one
SELECT count(*)::bigint
FROM users u
JOIN user_roles ur ON ur.user_id = u.id
LEFT JOIN candidate_profiles cp ON cp.user_id = u.id
WHERE ur.role = 'candidate' AND u.status != 'deleted'
AND ($1::text = '' OR cp.name ILIKE '%' || $1 || '%')
AND ($2::text = '' OR cp.verification_status = $2)
AND ($3::text = '' OR u.status = $3);

-- name: AdminGetCandidateDetail :one
SELECT u.id, u.clerk_user_id, u.email, u.status, u.created_at,
       cp.id AS profile_id, cp.name, cp.headline, cp.bio, cp.verification_status,
       cp.profile_completion, cp.profile_status, cp.county_id, cp.phone
FROM users u
JOIN user_roles ur ON ur.user_id = u.id
LEFT JOIN candidate_profiles cp ON cp.user_id = u.id
WHERE ur.role = 'candidate' AND u.id = $1;

-- name: AdminUpdateUserStatus :one
UPDATE users SET status = $2, updated_at = now() WHERE id = $1
RETURNING id, clerk_user_id, email, status, created_at, updated_at;

-- name: AdminListEmployers :many
SELECT u.id, u.clerk_user_id, u.email, u.status, u.created_at,
       ep.organization, ep.contact_name, ep.county_id
FROM users u
JOIN user_roles ur ON ur.user_id = u.id
LEFT JOIN employer_profiles ep ON ep.user_id = u.id
WHERE ur.role = 'employer' AND u.status != 'deleted'
ORDER BY u.created_at DESC
LIMIT $1 OFFSET $2;

-- name: AdminCountEmployersFiltered :one
SELECT count(*)::bigint
FROM users u
JOIN user_roles ur ON ur.user_id = u.id
LEFT JOIN employer_profiles ep ON ep.user_id = u.id
WHERE ur.role = 'employer' AND u.status != 'deleted'
AND ($1::text = '' OR ep.organization ILIKE '%' || $1 || '%')
AND ($2::text = '' OR u.status = $2);

-- name: AdminGetEmployerDetail :one
SELECT u.id, u.clerk_user_id, u.email, u.status, u.created_at,
       ep.id AS profile_id, ep.organization, ep.contact_name, ep.county_id, ep.about
FROM users u
JOIN user_roles ur ON ur.user_id = u.id
LEFT JOIN employer_profiles ep ON ep.user_id = u.id
WHERE ur.role = 'employer' AND u.id = $1;

-- name: AdminListPayments :many
SELECT p.id, p.employer_id, p.package_id, p.provider, p.provider_ref, p.status,
       p.amount_cents, p.currency, p.paid_at, p.created_at,
       ep.organization, pkg.name AS package_name
FROM payments p
JOIN employer_profiles ep ON p.employer_id = ep.id
JOIN packages pkg ON p.package_id = pkg.id
WHERE ($1::text = '' OR p.status = $1)
ORDER BY p.created_at DESC
LIMIT $2 OFFSET $3;

-- name: AdminCountPaymentsFiltered :one
SELECT count(*)::bigint
FROM payments p
WHERE ($1::text = '' OR p.status = $1);

-- name: AdminGetRevenueSummary :one
SELECT
    COALESCE(sum(CASE WHEN status = 'paid' THEN amount_cents ELSE 0 END), 0)::bigint AS total_revenue_cents,
    count(*)::bigint AS transaction_count,
    COALESCE(sum(CASE WHEN status = 'refunded' THEN amount_cents ELSE 0 END), 0)::bigint AS refund_total_cents
FROM payments;

-- name: AdminRefundPayment :one
UPDATE payments SET status = 'refunded', updated_at = now() WHERE id = $1 AND status = 'paid'
RETURNING id, employer_id, package_id, provider, provider_ref, status, amount_cents, currency, phone, paid_at, created_at, updated_at;

-- name: AdminListAllPackages :many
SELECT id, name, description, price_cents, currency, access_duration_days,
       contact_unlock_limit, permitted_features, package_type, active, created_at, updated_at
FROM packages
WHERE deleted_at IS NULL
ORDER BY created_at ASC;

-- name: AdminCreatePackage :one
INSERT INTO packages (name, description, price_cents, currency, access_duration_days, contact_unlock_limit, permitted_features, package_type, active)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
RETURNING id, name, description, price_cents, currency, access_duration_days, contact_unlock_limit, permitted_features, package_type, active, created_at, updated_at;

-- name: AdminUpdatePackage :one
UPDATE packages SET name = $2, description = $3, price_cents = $4, access_duration_days = $5,
       contact_unlock_limit = $6, permitted_features = $7, active = $8, updated_at = now()
WHERE id = $1 AND deleted_at IS NULL
RETURNING id, name, description, price_cents, currency, access_duration_days, contact_unlock_limit, permitted_features, package_type, active, created_at, updated_at;

-- name: AdminSoftDeletePackage :exec
UPDATE packages SET deleted_at = now(), active = false, updated_at = now() WHERE id = $1 AND deleted_at IS NULL;

-- name: AdminCountActiveEntitlementsForPackage :one
SELECT count(*)::bigint FROM entitlements WHERE package_id = $1 AND status = 'active';

-- name: AdminListCategories :many
SELECT id, name, type, active, created_at, updated_at
FROM categories
WHERE deleted_at IS NULL
ORDER BY type ASC, name ASC;

-- name: AdminCreateCategory :one
INSERT INTO categories (name, type, active)
VALUES ($1, $2, true)
RETURNING id, name, type, active, created_at, updated_at;

-- name: AdminUpdateCategory :one
UPDATE categories SET name = $2, type = $3, active = $4, updated_at = now()
WHERE id = $1 AND deleted_at IS NULL
RETURNING id, name, type, active, created_at, updated_at;

-- name: AdminSoftDeleteCategory :exec
UPDATE categories SET deleted_at = now(), active = false, updated_at = now() WHERE id = $1 AND deleted_at IS NULL;

-- name: AdminListAuditLog :many
SELECT a.id, a.admin_id, a.action_type, a.entity_type, a.entity_id, a.details, a.created_at,
       u.email AS admin_email
FROM audit_log a
JOIN users u ON a.admin_id = u.id
WHERE ($1::text = '' OR a.action_type = $1)
ORDER BY a.created_at DESC
LIMIT $2 OFFSET $3;

-- name: AdminCountAuditLogFiltered :one
SELECT count(*)::bigint FROM audit_log
WHERE ($1::text = '' OR action_type = $1);

-- name: AdminListVerificationsForQueue :many
SELECT v.id, v.candidate_id, v.document_type, v.status, v.created_at, v.updated_at,
       cp.name AS candidate_name
FROM verifications v
JOIN candidate_profiles cp ON v.candidate_id = cp.id
WHERE v.status = 'pending'
ORDER BY v.created_at ASC
LIMIT $1 OFFSET $2;

-- name: AdminCountPendingVerificationsFiltered :one
SELECT count(*)::bigint FROM verifications WHERE status = 'pending';

-- name: AdminReviewVerification :one
UPDATE verifications
SET status = $2, reviewer_id = $3, review_date = now(), review_notes = $4, updated_at = now()
WHERE id = $1 AND status = 'pending'
RETURNING id, candidate_id, document_type, status, reviewer_id, review_date, review_notes, premium_category_awarded, storage_key, created_at, updated_at;