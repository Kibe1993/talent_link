-- name: GetEmployerProfileByUserID :one
SELECT * FROM employer_profiles WHERE user_id = $1;

-- name: UpsertEmployerProfile :one
INSERT INTO employer_profiles (
    user_id, county_id, industry_id,
    organization, about, business_email,
    contact_name, contact_title, contact_phone,
    business_location, website, details
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
ON CONFLICT (user_id) DO UPDATE SET
    county_id = EXCLUDED.county_id,
    industry_id = EXCLUDED.industry_id,
    organization = EXCLUDED.organization,
    about = EXCLUDED.about,
    business_email = EXCLUDED.business_email,
    contact_name = EXCLUDED.contact_name,
    contact_title = EXCLUDED.contact_title,
    contact_phone = EXCLUDED.contact_phone,
    business_location = EXCLUDED.business_location,
    website = EXCLUDED.website,
    details = EXCLUDED.details,
    updated_at = now()
RETURNING *;

-- name: SaveCandidate :one
INSERT INTO saved_candidates (employer_id, candidate_id)
VALUES ($1, $2)
ON CONFLICT (employer_id, candidate_id) DO NOTHING
RETURNING *;

-- name: RemoveSavedCandidate :exec
DELETE FROM saved_candidates WHERE employer_id = $1 AND candidate_id = $2;

-- name: ListSavedCandidates :many
SELECT sc.*, cp.name, cp.headline, cp.field, cp.county_id
FROM saved_candidates sc
JOIN candidate_profiles cp ON sc.candidate_id = cp.id
WHERE sc.employer_id = $1
ORDER BY sc.created_at DESC;

-- name: GetActiveEntitlement :one
SELECT * FROM entitlements
WHERE employer_id = $1 AND status = 'active' AND expires_at > now()
ORDER BY expires_at DESC LIMIT 1;

-- name: InsertUnlockedContact :one
INSERT INTO unlocked_contacts (employer_id, candidate_id, entitlement_id)
VALUES ($1, $2, $3)
ON CONFLICT (employer_id, candidate_id) DO NOTHING
RETURNING *;

-- name: IncrementUnlocksUsed :exec
UPDATE entitlements SET unlocks_used = unlocks_used + 1, updated_at = now()
WHERE id = $1 AND unlocks_used < unlock_limit;

-- name: ListUnlockedContacts :many
SELECT uc.*, cp.name, cp.headline, cp.phone, cp.email
FROM unlocked_contacts uc
JOIN candidate_profiles cp ON uc.candidate_id = cp.id
WHERE uc.employer_id = $1
ORDER BY uc.unlocked_at DESC;

-- name: RecordProfileView :exec
INSERT INTO profile_views (candidate_id, viewer_id, viewer_role)
VALUES ($1, $2, $3);

-- name: CountProfileViews :one
SELECT count(*) FROM profile_views WHERE candidate_id = $1 AND viewer_role = 'employer';