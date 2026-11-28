-- name: GetCandidateProfileByUserID :one
SELECT * FROM candidate_profiles
WHERE user_id = $1;

-- name: GetCandidateProfileByID :one
SELECT * FROM candidate_profiles
WHERE id = $1;

-- name: ListPublishedCandidates :many
SELECT * FROM candidate_profiles
WHERE profile_status = 'published'
  AND visibility = 'visible'
  AND last_updated_at > now() - interval '90 days'
ORDER BY last_updated_at DESC
LIMIT $1 OFFSET $2;

-- name: SearchCandidates :many
SELECT * FROM candidate_profiles
WHERE profile_status = 'published'
  AND visibility = 'visible'
  AND last_updated_at > now() - interval '90 days'
  AND ($1::text IS NULL OR search_tsv @@ plainto_tsquery('english', $1))
  AND ($2::uuid IS NULL OR county_id = $2)
  AND ($3::uuid IS NULL OR industry_id = $3)
  AND ($4::uuid IS NULL OR occupation_id = $4)
ORDER BY last_updated_at DESC
LIMIT $5 OFFSET $6;

-- name: UpsertCandidateProfile :one
INSERT INTO candidate_profiles (
    user_id, county_id, industry_id, occupation_id,
    name, headline, field, qualification, years, availability, rate_label, bio, skills, phone, email,
    profile_status, visibility, details, last_updated_at, updated_at
) VALUES (
    $1, $2, $3, $4,
    $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
    $16, $17, $18, now(), now()
)
ON CONFLICT (user_id) DO UPDATE SET
    county_id = EXCLUDED.county_id,
    industry_id = EXCLUDED.industry_id,
    occupation_id = EXCLUDED.occupation_id,
    name = EXCLUDED.name,
    headline = EXCLUDED.headline,
    field = EXCLUDED.field,
    qualification = EXCLUDED.qualification,
    years = EXCLUDED.years,
    availability = EXCLUDED.availability,
    rate_label = EXCLUDED.rate_label,
    bio = EXCLUDED.bio,
    skills = EXCLUDED.skills,
    phone = EXCLUDED.phone,
    email = EXCLUDED.email,
    profile_status = EXCLUDED.profile_status,
    visibility = EXCLUDED.visibility,
    details = EXCLUDED.details,
    last_updated_at = now(),
    updated_at = now()
WHERE candidate_profiles.profile_status = 'hidden-inactivity' OR candidate_profiles.profile_status = 'draft' OR candidate_profiles.profile_status = 'published' OR candidate_profiles.profile_status = 'requires-attention'
RETURNING *;

-- name: UpdateCandidateProfileVisibility :one
UPDATE candidate_profiles
SET visibility = $2, updated_at = now()
WHERE user_id = $1
RETURNING *;

-- name: UpdateCandidateProfileStatus :one
UPDATE candidate_profiles
SET profile_status = $2, verification_status = $3, updated_at = now()
WHERE id = $1
RETURNING *;

-- name: UpdateCandidateCompletion :one
UPDATE candidate_profiles
SET profile_completion = $2, updated_at = now()
WHERE id = $1
RETURNING *;

-- name: UpsertCandidateDraft :one
INSERT INTO candidate_drafts (user_id, step, data, updated_at)
VALUES ($1, $2, $3, now())
ON CONFLICT (user_id, step) DO UPDATE SET
    data = EXCLUDED.data,
    updated_at = now()
RETURNING *;

-- name: GetCandidateDrafts :many
SELECT * FROM candidate_drafts
WHERE user_id = $1
ORDER BY step ASC;

-- name: DeleteCandidateDrafts :exec
DELETE FROM candidate_drafts
WHERE user_id = $1;

-- name: ListCandidateDocuments :many
SELECT * FROM candidate_documents
WHERE candidate_profile_id = $1
ORDER BY created_at DESC;

-- name: CreateCandidateDocument :one
INSERT INTO candidate_documents (
    candidate_profile_id, kind, storage_key, original_filename, mime_type, size_bytes, acl
) VALUES ($1, $2, $3, $4, $5, $6, $7)
RETURNING *;

-- name: DeleteCandidateDocument :exec
DELETE FROM candidate_documents
WHERE id = $1 AND candidate_profile_id = $2;

-- name: ListCandidateVideos :many
SELECT * FROM candidate_videos
WHERE candidate_profile_id = $1
ORDER BY created_at DESC;

-- name: CreateCandidateVideo :one
INSERT INTO candidate_videos (
    candidate_profile_id, kind, storage_key, language, duration_seconds, size_bytes
) VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *;

-- name: DeleteCandidateVideo :exec
DELETE FROM candidate_videos
WHERE id = $1 AND candidate_profile_id = $2;

-- name: ListIndustries :many
SELECT * FROM industries
ORDER BY name ASC;

-- name: ListOccupationsByIndustry :many
SELECT * FROM occupations
WHERE industry_id = $1
ORDER BY name ASC;

-- name: ListAllOccupations :many
SELECT * FROM occupations
ORDER BY name ASC;