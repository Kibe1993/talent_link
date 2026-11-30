-- Marketplace event tracking queries.
-- Tables: search_events (migration 00007), profile_views (migration 00004).
-- profile_views insert/count queries also exist in marketplace_employer.sql
-- (RecordProfileView, CountProfileViews) — those are reused directly.

-- name: InsertSearchEvent :exec
INSERT INTO search_events (employer_id, query, filters, result_count)
VALUES ($1, $2, $3, $4);

-- name: CountEmployerSearches :one
SELECT count(*) FROM search_events WHERE employer_id = $1;

-- name: CountSearchesByDay :many
SELECT date_trunc('day', searched_at) AS day, count(*) AS count
FROM search_events
WHERE employer_id = $1 AND searched_at >= $2
GROUP BY day
ORDER BY day;

-- name: CountDistinctViewedCandidatesForEmployer :one
SELECT count(DISTINCT candidate_id) FROM profile_views
WHERE viewer_id = $1 AND viewer_role = 'employer';

-- name: InsertProfileView :exec
INSERT INTO profile_views (candidate_id, viewer_id, viewer_role)
VALUES ($1, $2, $3);

-- name: CountProfileViewsForCandidate :one
SELECT count(*) FROM profile_views
WHERE candidate_id = $1 AND viewer_role = 'employer';