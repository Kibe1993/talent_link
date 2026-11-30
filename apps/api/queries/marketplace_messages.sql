-- Marketplace messages queries.
-- Table: messages (migration 00008).
-- Queries for sending, listing, counting, and marking messages as read.

-- name: InsertMessage :one
INSERT INTO messages (employer_id, candidate_id, sender_role, subject, body)
VALUES ($1, $2, $3, $4, $5)
RETURNING *;

-- name: ListMessagesForCandidate :many
SELECT m.*, cp.name AS candidate_name, ep.organization AS employer_name
FROM messages m
JOIN candidate_profiles cp ON m.candidate_id = cp.id
JOIN employer_profiles ep ON m.employer_id = ep.id
WHERE m.candidate_id = $1
  AND ($2::boolean IS NULL OR m.read = false)
ORDER BY m.created_at DESC;

-- name: ListMessagesForEmployer :many
SELECT m.*, cp.name AS candidate_name, ep.organization AS employer_name
FROM messages m
JOIN candidate_profiles cp ON m.candidate_id = cp.id
JOIN employer_profiles ep ON m.employer_id = ep.id
WHERE m.employer_id = $1
  AND ($2::boolean IS NULL OR m.read = false)
ORDER BY m.created_at DESC;

-- name: CountUnreadForCandidate :one
SELECT count(*) FROM messages
WHERE candidate_id = $1 AND sender_role = 'employer' AND read = false;

-- name: CountUnreadForEmployer :one
SELECT count(*) FROM messages
WHERE employer_id = $1 AND sender_role = 'candidate' AND read = false;

-- name: GetMessageByID :one
SELECT * FROM messages WHERE id = $1;

-- name: MarkMessageAsRead :exec
UPDATE messages SET read = true WHERE id = $1 AND read = false;

-- name: CheckCandidateUnlocked :one
SELECT 1 FROM unlocked_contacts
WHERE employer_id = $1 AND candidate_id = $2;