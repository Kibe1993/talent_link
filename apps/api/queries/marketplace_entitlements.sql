-- Marketplace entitlement queries.
-- Table: entitlements, unlocked_contacts, employer_profiles (migration 00004).
-- Queries for active entitlement lookup and contact-unlock verification.
-- Existing entitlement queries (CreateEntitlement, IncrementUnlocksUsed,
-- CreateUnlockedContact) are in marketplace_payments.sql and marketplace_employer.sql.

-- name: GetActiveEntitlementForEmployer :one
SELECT id, employer_id, unlock_limit, unlocks_used, expires_at
FROM entitlements
WHERE employer_id = $1 AND status = 'active' AND expires_at > now()
ORDER BY expires_at DESC
LIMIT 1;

-- name: CheckUnlockedContact :one
SELECT 1 FROM unlocked_contacts
WHERE employer_id = $1 AND candidate_id = $2;
-- name: GetActiveEntitlementForUpdate :one
SELECT * FROM entitlements
WHERE employer_id = $1 AND status = 'active'
ORDER BY expires_at DESC
LIMIT 1
FOR UPDATE;

-- name: CheckAlreadyUnlocked :one
SELECT 1 FROM unlocked_contacts
WHERE employer_id = $1 AND candidate_id = $2;

-- name: InsertUnlockedContactWithEntitlement :one
INSERT INTO unlocked_contacts (employer_id, candidate_id, entitlement_id)
VALUES ($1, $2, $3)
ON CONFLICT (employer_id, candidate_id) DO NOTHING
RETURNING id, employer_id, candidate_id, entitlement_id, unlocked_at;

-- name: IncrementUnlocksUsedByID :exec
UPDATE entitlements
SET unlocks_used = unlocks_used + 1, updated_at = now()
WHERE id = $1;

-- name: GetCandidateContactByID :one
SELECT phone, email FROM candidate_profiles
WHERE id = $1;

-- name: ListUnlockedContactsForEmployer :many
SELECT uc.id, uc.candidate_id, uc.unlocked_at, cp.name, cp.headline, cp.phone, cp.email
FROM unlocked_contacts uc
JOIN candidate_profiles cp ON uc.candidate_id = cp.id
WHERE uc.employer_id = $1
ORDER BY uc.unlocked_at DESC;