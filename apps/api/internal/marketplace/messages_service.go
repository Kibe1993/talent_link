package marketplace

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

var (
	ErrCandidateNotUnlocked = errors.New("candidate not unlocked")
	ErrForbidden            = errors.New("forbidden")
)

// Message is a single message between an employer and a candidate.
type Message struct {
	ID          uuid.UUID
	EmployerID  uuid.UUID
	CandidateID uuid.UUID
	SenderRole  string
	Subject     string
	Body        string
	Read        bool
	CreatedAt   time.Time
}

// MessageWithCounterpart includes the counterpart's name for list views.
type MessageWithCounterpart struct {
	Message
	CounterpartName string
}

// MessageRepository persists and reads messages.
type MessageRepository interface {
	InsertMessage(ctx context.Context, employerID, candidateID uuid.UUID, senderRole, subject, body string) (Message, error)
	ListMessagesForCandidate(ctx context.Context, candidateID uuid.UUID, unreadOnly *bool) ([]MessageWithCounterpart, error)
	ListMessagesForEmployer(ctx context.Context, employerID uuid.UUID, unreadOnly *bool) ([]MessageWithCounterpart, error)
	CountUnreadForCandidate(ctx context.Context, candidateID uuid.UUID) (int64, error)
	CountUnreadForEmployer(ctx context.Context, employerID uuid.UUID) (int64, error)
	GetMessageByID(ctx context.Context, id uuid.UUID) (Message, error)
	MarkMessageAsRead(ctx context.Context, id uuid.UUID) error
	CheckCandidateUnlocked(ctx context.Context, employerID, candidateID uuid.UUID) (bool, error)
}

// MessagesService handles message sending, listing, and read state.
type MessagesService struct {
	repo MessageRepository
}

func NewMessagesService(repo MessageRepository) *MessagesService {
	return &MessagesService{repo: repo}
}

// Send creates a message from an employer to a candidate.
// The employer must have unlocked the candidate's contact first.
func (s *MessagesService) Send(ctx context.Context, employerID, candidateID uuid.UUID, subject, body string) (Message, error) {
	if len(subject) > 200 {
		return Message{}, ErrInvalidBody
	}
	if len(body) > 5000 {
		return Message{}, ErrBodyTooLong
	}

	unlocked, err := s.repo.CheckCandidateUnlocked(ctx, employerID, candidateID)
	if err != nil {
		return Message{}, err
	}
	if !unlocked {
		return Message{}, ErrCandidateNotUnlocked
	}

	msg, err := s.repo.InsertMessage(ctx, employerID, candidateID, "employer", subject, body)
	if err != nil {
		return Message{}, err
	}
	slog.Info("message.sent", "employer_id", employerID, "candidate_id", candidateID, "message_id", msg.ID)
	return msg, nil
}

// ListForCandidate returns messages for a candidate's inbox.
func (s *MessagesService) ListForCandidate(ctx context.Context, candidateID uuid.UUID, unreadOnly bool) ([]MessageWithCounterpart, error) {
	var filter *bool
	if unreadOnly {
		t := true
		filter = &t
	}
	return s.repo.ListMessagesForCandidate(ctx, candidateID, filter)
}

// ListForEmployer returns messages sent by an employer.
func (s *MessagesService) ListForEmployer(ctx context.Context, employerID uuid.UUID, unreadOnly bool) ([]MessageWithCounterpart, error) {
	var filter *bool
	if unreadOnly {
		t := true
		filter = &t
	}
	return s.repo.ListMessagesForEmployer(ctx, employerID, filter)
}

// GetUnreadCount returns the unread message count for a user based on their role.
func (s *MessagesService) GetUnreadCount(ctx context.Context, profileID uuid.UUID, role string) (int64, error) {
	if role == "candidate" {
		return s.repo.CountUnreadForCandidate(ctx, profileID)
	}
	return s.repo.CountUnreadForEmployer(ctx, profileID)
}

// MarkAsRead marks a message as read if the recipient owns it.
// Idempotent — already-read messages are a no-op.
func (s *MessagesService) MarkAsRead(ctx context.Context, messageID, recipientID uuid.UUID, recipientRole string) error {
	msg, err := s.repo.GetMessageByID(ctx, messageID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		return err
	}

	if recipientRole == "candidate" {
		if msg.CandidateID != recipientID {
			return ErrForbidden
		}
	} else {
		if msg.EmployerID != recipientID {
			return ErrForbidden
		}
	}

	if err := s.repo.MarkMessageAsRead(ctx, messageID); err != nil {
		return err
	}
	slog.Info("message.read", "message_id", messageID, "reader_id", recipientID)
	return nil
}
