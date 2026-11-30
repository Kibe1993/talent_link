package marketplace

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type mockMessageRepo struct {
	insertedMsg        Message
	insertErr          error
	candidateList      []MessageWithCounterpart
	candidateListErr   error
	employerList       []MessageWithCounterpart
	employerListErr    error
	unreadCandidate    int64
	unreadCandidateErr error
	unreadEmployer     int64
	unreadEmployerErr  error
	messageByID        Message
	messageByIDErr     error
	markReadErr        error
	unlocked           bool
	unlockedErr        error
}

func (m *mockMessageRepo) InsertMessage(_ context.Context, _, _ uuid.UUID, _, _, _ string) (Message, error) {
	return m.insertedMsg, m.insertErr
}

func (m *mockMessageRepo) ListMessagesForCandidate(_ context.Context, _ uuid.UUID, _ *bool) ([]MessageWithCounterpart, error) {
	return m.candidateList, m.candidateListErr
}

func (m *mockMessageRepo) ListMessagesForEmployer(_ context.Context, _ uuid.UUID, _ *bool) ([]MessageWithCounterpart, error) {
	return m.employerList, m.employerListErr
}

func (m *mockMessageRepo) CountUnreadForCandidate(_ context.Context, _ uuid.UUID) (int64, error) {
	return m.unreadCandidate, m.unreadCandidateErr
}

func (m *mockMessageRepo) CountUnreadForEmployer(_ context.Context, _ uuid.UUID) (int64, error) {
	return m.unreadEmployer, m.unreadEmployerErr
}

func (m *mockMessageRepo) GetMessageByID(_ context.Context, _ uuid.UUID) (Message, error) {
	return m.messageByID, m.messageByIDErr
}

func (m *mockMessageRepo) MarkMessageAsRead(_ context.Context, _ uuid.UUID) error {
	return m.markReadErr
}

func (m *mockMessageRepo) CheckCandidateUnlocked(_ context.Context, _, _ uuid.UUID) (bool, error) {
	return m.unlocked, m.unlockedErr
}

func TestMessagesSendSuccess(t *testing.T) {
	msgID := uuid.New()
	repo := &mockMessageRepo{
		unlocked:    true,
		insertedMsg: Message{ID: msgID, CreatedAt: time.Now()},
	}
	svc := NewMessagesService(repo)
	msg, err := svc.Send(context.Background(), uuid.New(), uuid.New(), "Hello", "Test body")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if msg.ID != msgID {
		t.Fatalf("expected %s, got %s", msgID, msg.ID)
	}
}

func TestMessagesSendCandidateNotUnlocked(t *testing.T) {
	repo := &mockMessageRepo{unlocked: false}
	svc := NewMessagesService(repo)
	_, err := svc.Send(context.Background(), uuid.New(), uuid.New(), "Hello", "Test")
	if !errors.Is(err, ErrCandidateNotUnlocked) {
		t.Fatalf("expected ErrCandidateNotUnlocked, got %v", err)
	}
}

func TestMessagesSendSubjectTooLong(t *testing.T) {
	repo := &mockMessageRepo{unlocked: true}
	svc := NewMessagesService(repo)
	longSubject := make([]byte, 201)
	for i := range longSubject {
		longSubject[i] = 'x'
	}
	_, err := svc.Send(context.Background(), uuid.New(), uuid.New(), string(longSubject), "Test")
	if !errors.Is(err, ErrInvalidBody) {
		t.Fatalf("expected ErrInvalidBody, got %v", err)
	}
}

func TestMessagesSendBodyTooLong(t *testing.T) {
	repo := &mockMessageRepo{unlocked: true}
	svc := NewMessagesService(repo)
	longBody := make([]byte, 5001)
	for i := range longBody {
		longBody[i] = 'x'
	}
	_, err := svc.Send(context.Background(), uuid.New(), uuid.New(), "Hello", string(longBody))
	if !errors.Is(err, ErrBodyTooLong) {
		t.Fatalf("expected ErrBodyTooLong, got %v", err)
	}
}

func TestMessagesSendRepoError(t *testing.T) {
	repo := &mockMessageRepo{unlocked: true, insertErr: errors.New("db down")}
	svc := NewMessagesService(repo)
	_, err := svc.Send(context.Background(), uuid.New(), uuid.New(), "Hello", "Test")
	if err == nil {
		t.Fatal("expected error, got nil")
	}
}

func TestMessagesSendUnlockedCheckError(t *testing.T) {
	repo := &mockMessageRepo{unlockedErr: errors.New("db down")}
	svc := NewMessagesService(repo)
	_, err := svc.Send(context.Background(), uuid.New(), uuid.New(), "Hello", "Test")
	if err == nil {
		t.Fatal("expected error, got nil")
	}
}

func TestMessagesListForCandidateSuccess(t *testing.T) {
	repo := &mockMessageRepo{
		candidateList: []MessageWithCounterpart{
			{Message: Message{ID: uuid.New()}, CounterpartName: "Acme Corp"},
		},
	}
	svc := NewMessagesService(repo)
	msgs, err := svc.ListForCandidate(context.Background(), uuid.New(), false)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(msgs) != 1 {
		t.Fatalf("expected 1 message, got %d", len(msgs))
	}
}

func TestMessagesListForCandidateWithUnreadFilter(t *testing.T) {
	repo := &mockMessageRepo{candidateList: []MessageWithCounterpart{}}
	svc := NewMessagesService(repo)
	msgs, err := svc.ListForCandidate(context.Background(), uuid.New(), true)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(msgs) != 0 {
		t.Fatalf("expected 0 messages, got %d", len(msgs))
	}
}

func TestMessagesListForEmployerSuccess(t *testing.T) {
	repo := &mockMessageRepo{
		employerList: []MessageWithCounterpart{
			{Message: Message{ID: uuid.New()}, CounterpartName: "Jane Doe"},
		},
	}
	svc := NewMessagesService(repo)
	msgs, err := svc.ListForEmployer(context.Background(), uuid.New(), false)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(msgs) != 1 {
		t.Fatalf("expected 1 message, got %d", len(msgs))
	}
}

func TestMessagesListForEmployerWithUnreadFilter(t *testing.T) {
	repo := &mockMessageRepo{employerList: []MessageWithCounterpart{}}
	svc := NewMessagesService(repo)
	msgs, err := svc.ListForEmployer(context.Background(), uuid.New(), true)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(msgs) != 0 {
		t.Fatalf("expected 0 messages, got %d", len(msgs))
	}
}

func TestMessagesGetUnreadCountForCandidate(t *testing.T) {
	repo := &mockMessageRepo{unreadCandidate: 5}
	svc := NewMessagesService(repo)
	count, err := svc.GetUnreadCount(context.Background(), uuid.New(), "candidate")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if count != 5 {
		t.Fatalf("expected 5, got %d", count)
	}
}

func TestMessagesGetUnreadCountForEmployer(t *testing.T) {
	repo := &mockMessageRepo{unreadEmployer: 3}
	svc := NewMessagesService(repo)
	count, err := svc.GetUnreadCount(context.Background(), uuid.New(), "employer")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if count != 3 {
		t.Fatalf("expected 3, got %d", count)
	}
}

func TestMessagesMarkAsReadSuccess(t *testing.T) {
	candidateID := uuid.New()
	repo := &mockMessageRepo{
		messageByID: Message{ID: uuid.New(), CandidateID: candidateID},
	}
	svc := NewMessagesService(repo)
	err := svc.MarkAsRead(context.Background(), uuid.New(), candidateID, "candidate")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestMessagesMarkAsReadNotFound(t *testing.T) {
	repo := &mockMessageRepo{messageByIDErr: pgx.ErrNoRows}
	svc := NewMessagesService(repo)
	err := svc.MarkAsRead(context.Background(), uuid.New(), uuid.New(), "candidate")
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}

func TestMessagesMarkAsReadForbiddenWrongCandidate(t *testing.T) {
	repo := &mockMessageRepo{
		messageByID: Message{ID: uuid.New(), CandidateID: uuid.New()},
	}
	svc := NewMessagesService(repo)
	err := svc.MarkAsRead(context.Background(), uuid.New(), uuid.New(), "candidate")
	if !errors.Is(err, ErrForbidden) {
		t.Fatalf("expected ErrForbidden, got %v", err)
	}
}

func TestMessagesMarkAsReadForbiddenWrongEmployer(t *testing.T) {
	repo := &mockMessageRepo{
		messageByID: Message{ID: uuid.New(), EmployerID: uuid.New()},
	}
	svc := NewMessagesService(repo)
	err := svc.MarkAsRead(context.Background(), uuid.New(), uuid.New(), "employer")
	if !errors.Is(err, ErrForbidden) {
		t.Fatalf("expected ErrForbidden, got %v", err)
	}
}

func TestMessagesMarkAsReadIdempotent(t *testing.T) {
	candidateID := uuid.New()
	msgID := uuid.New()
	repo := &mockMessageRepo{
		messageByID: Message{ID: msgID, CandidateID: candidateID, Read: true},
	}
	svc := NewMessagesService(repo)
	err := svc.MarkAsRead(context.Background(), msgID, candidateID, "candidate")
	if err != nil {
		t.Fatalf("marking already-read message should succeed (idempotent), got: %v", err)
	}
}

func TestMessagesMarkAsReadRepoError(t *testing.T) {
	candidateID := uuid.New()
	repo := &mockMessageRepo{
		messageByID: Message{CandidateID: candidateID},
		markReadErr: errors.New("db down"),
	}
	svc := NewMessagesService(repo)
	err := svc.MarkAsRead(context.Background(), uuid.New(), candidateID, "candidate")
	if err == nil {
		t.Fatal("expected error, got nil")
	}
}
