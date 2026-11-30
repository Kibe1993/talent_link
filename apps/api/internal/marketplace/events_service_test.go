package marketplace

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
)

type mockEventRepo struct {
	profileViewErr     error
	searchEventErr     error
	profileViewsCount  int64
	profileViewsErr    error
	distinctViewsCount int64
	distinctViewsErr   error
	searchesCount      int64
	searchesErr        error
}

func (m *mockEventRepo) InsertProfileView(_ context.Context, _, _ uuid.UUID, _ string) error {
	return m.profileViewErr
}

func (m *mockEventRepo) InsertSearchEvent(_ context.Context, _ uuid.UUID, _ string, _ []byte, _ int32) error {
	return m.searchEventErr
}

func (m *mockEventRepo) CountProfileViewsForCandidate(_ context.Context, _ uuid.UUID) (int64, error) {
	return m.profileViewsCount, m.profileViewsErr
}

func (m *mockEventRepo) CountDistinctViewedCandidatesForEmployer(_ context.Context, _ uuid.UUID) (int64, error) {
	return m.distinctViewsCount, m.distinctViewsErr
}

func (m *mockEventRepo) CountEmployerSearches(_ context.Context, _ uuid.UUID) (int64, error) {
	return m.searchesCount, m.searchesErr
}

func TestEventsServiceRecordProfileView(t *testing.T) {
	svc := NewEventsService(&mockEventRepo{})
	if err := svc.RecordProfileView(context.Background(), uuid.New(), uuid.New(), "employer"); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestEventsServiceRecordProfileViewError(t *testing.T) {
	svc := NewEventsService(&mockEventRepo{profileViewErr: errors.New("db error")})
	if err := svc.RecordProfileView(context.Background(), uuid.New(), uuid.New(), "employer"); err == nil {
		t.Fatal("expected error to propagate")
	}
}

func TestEventsServiceRecordSearchEvent(t *testing.T) {
	svc := NewEventsService(&mockEventRepo{})
	filters := map[string]string{"county": "nairobi"}
	if err := svc.RecordSearchEvent(context.Background(), uuid.New(), "developer", filters, 42); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestEventsServiceRecordSearchEventNilFilters(t *testing.T) {
	svc := NewEventsService(&mockEventRepo{})
	if err := svc.RecordSearchEvent(context.Background(), uuid.New(), "developer", nil, 0); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestEventsServiceRecordSearchEventError(t *testing.T) {
	svc := NewEventsService(&mockEventRepo{searchEventErr: errors.New("db error")})
	if err := svc.RecordSearchEvent(context.Background(), uuid.New(), "developer", nil, 0); err == nil {
		t.Fatal("expected error to propagate")
	}
}

func TestEventsServiceCountProfileViewsForCandidate(t *testing.T) {
	svc := NewEventsService(&mockEventRepo{profileViewsCount: 5})
	got, err := svc.CountProfileViewsForCandidate(context.Background(), uuid.New())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got != 5 {
		t.Fatalf("expected 5, got %d", got)
	}
}

func TestEventsServiceCountProfileViewsZero(t *testing.T) {
	svc := NewEventsService(&mockEventRepo{profileViewsCount: 0})
	got, err := svc.CountProfileViewsForCandidate(context.Background(), uuid.New())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got != 0 {
		t.Fatalf("expected 0, got %d", got)
	}
}

func TestEventsServiceCountDistinctViewedCandidates(t *testing.T) {
	svc := NewEventsService(&mockEventRepo{distinctViewsCount: 3})
	got, err := svc.CountDistinctViewedCandidatesForEmployer(context.Background(), uuid.New())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got != 3 {
		t.Fatalf("expected 3, got %d", got)
	}
}

func TestEventsServiceCountEmployerSearches(t *testing.T) {
	svc := NewEventsService(&mockEventRepo{searchesCount: 10})
	got, err := svc.CountEmployerSearches(context.Background(), uuid.New())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got != 10 {
		t.Fatalf("expected 10, got %d", got)
	}
}
