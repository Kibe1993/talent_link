-- name: CreateVerification :one
INSERT INTO verifications (candidate_id, document_type, status, storage_key)
VALUES ($1, $2, 'pending', $3)
RETURNING *;

-- name: GetVerificationByID :one
SELECT * FROM verifications WHERE id = $1;

-- name: ListPendingVerifications :many
SELECT v.*, cp.full_name AS candidate_name
FROM verifications v
JOIN candidate_profiles cp ON v.candidate_id = cp.id
WHERE v.status = 'pending'
ORDER BY v.created_at ASC;

-- name: ListVerificationsByCandidate :many
SELECT * FROM verifications WHERE candidate_id = $1 ORDER BY created_at DESC;

-- name: ReviewVerification :one
UPDATE verifications
SET status = $2, reviewer_id = $3, review_date = now(), review_notes = $4,
    premium_category_awarded = $5, updated_at = now()
WHERE id = $1
RETURNING *;

-- name: CreateScreeningRecord :one
INSERT INTO verification_screening_records (verification_id, check_type, outcome, notes)
VALUES ($1, $2, $3, $4)
RETURNING *;

-- name: ListScreeningRecords :many
SELECT * FROM verification_screening_records WHERE verification_id = $1;

-- name: InsertAuditLog :exec
INSERT INTO audit_log (admin_id, action_type, entity_type, entity_id, details)
VALUES ($1, $2, $3, $4, $5);

-- name: ListAuditLog :many
SELECT a.*, u.email AS admin_email
FROM audit_log a
JOIN users u ON a.admin_id = u.id
ORDER BY a.created_at DESC
LIMIT $1 OFFSET $2;

-- name: CreateNotification :exec
INSERT INTO notifications (recipient_id, type, title, body, entity_type, entity_id)
VALUES ($1, $2, $3, $4, $5, $6);

-- name: ListNotifications :many
SELECT * FROM notifications WHERE recipient_id = $1 ORDER BY created_at DESC;

-- name: ListUnreadNotifications :many
SELECT * FROM notifications WHERE recipient_id = $1 AND read = false ORDER BY created_at DESC;

-- name: MarkNotificationRead :exec
UPDATE notifications SET read = true WHERE id = $1 AND recipient_id = $2;

-- name: MarkAllNotificationsRead :exec
UPDATE notifications SET read = true WHERE recipient_id = $1 AND read = false;