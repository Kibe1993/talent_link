-- Marketplace candidates service queries.
-- Table: candidate_profiles, candidate_documents, candidate_videos, profile_views, saved_candidates.
-- Queries for tier-gated profile access, candidate dashboard aggregates, activity counts.
-- Existing candidate queries are in marketplace_candidate.sql.

-- name: CountShortlistedForCandidate :one
SELECT count(DISTINCT employer_id) FROM saved_candidates WHERE candidate_id = $1;