-- Marketplace employers service queries.
-- Table: employer_profiles, saved_candidates, unlocked_contacts, entitlements, payments, search_events.
-- Queries for employer dashboard aggregates, analytics, trends.
-- Existing employer queries are in marketplace_employer.sql.

-- name: CountSavedCandidates :one
SELECT count(*) FROM saved_candidates WHERE employer_id = $1;

-- name: CountUnlockedContacts :one
SELECT count(*) FROM unlocked_contacts WHERE employer_id = $1;

-- name: GetRecentPayments :many
SELECT id, amount_cents, status, created_at
FROM payments
WHERE employer_id = $1
ORDER BY created_at DESC
LIMIT 5;

-- name: GetActiveEntitlementWithTier :one
SELECT e.id, e.employer_id, e.unlocks_used, e.unlock_limit, e.expires_at, p.name AS tier
FROM entitlements e
JOIN packages p ON e.package_id = p.id
WHERE e.employer_id = $1 AND e.status = 'active' AND e.expires_at > now()
ORDER BY e.expires_at DESC
LIMIT 1;

-- name: GetSearchTrends :many
SELECT date_trunc('day', searched_at)::date AS day, count(*) AS count
FROM search_events
WHERE employer_id = $1 AND ($2::timestamptz IS NULL OR searched_at >= $2)
GROUP BY day
ORDER BY day;

-- name: GetSaveTrends :many
SELECT date_trunc('day', created_at)::date AS day, count(*) AS count
FROM saved_candidates
WHERE employer_id = $1 AND ($2::timestamptz IS NULL OR created_at >= $2)
GROUP BY day
ORDER BY day;

-- name: GetUnlockTrends :many
SELECT date_trunc('day', unlocked_at)::date AS day, count(*) AS count
FROM unlocked_contacts
WHERE employer_id = $1 AND ($2::timestamptz IS NULL OR unlocked_at >= $2)
GROUP BY day
ORDER BY day;