package marketplace

import (
	"context"
	"encoding/json"
	"log/slog"

	"github.com/google/uuid"
)

// EventRepository persists and reads marketplace events.
type EventRepository interface {
	InsertProfileView(ctx context.Context, candidateID, viewerID uuid.UUID, viewerRole string) error
	InsertSearchEvent(ctx context.Context, employerID uuid.UUID, query string, filters []byte, resultCount int32) error
	CountProfileViewsForCandidate(ctx context.Context, candidateID uuid.UUID) (int64, error)
	CountDistinctViewedCandidatesForEmployer(ctx context.Context, viewerID uuid.UUID) (int64, error)
	CountEmployerSearches(ctx context.Context, employerID uuid.UUID) (int64, error)
}

// EventsService records and aggregates marketplace events.
type EventsService struct {
	repo EventRepository
}

func NewEventsService(repo EventRepository) *EventsService {
	return &EventsService{repo: repo}
}

// RecordProfileView inserts a profile view event.
func (s *EventsService) RecordProfileView(ctx context.Context, viewerID, candidateID uuid.UUID, viewerRole string) error {
	if err := s.repo.InsertProfileView(ctx, candidateID, viewerID, viewerRole); err != nil {
		slog.Error("profile_view.record_failed", "err", err, "candidate_id", candidateID, "viewer_id", viewerID)
		return err
	}
	slog.Info("profile_view.recorded", "candidate_id", candidateID, "viewer_id", viewerID, "viewer_role", viewerRole)
	return nil
}

// RecordSearchEvent inserts a search event, marshaling filters to JSONB.
func (s *EventsService) RecordSearchEvent(ctx context.Context, employerID uuid.UUID, query string, filters any, resultCount int32) error {
	var filtersBytes []byte
	if filters != nil {
		var err error
		filtersBytes, err = json.Marshal(filters)
		if err != nil {
			slog.Error("search.record_failed", "err", err, "employer_id", employerID, "reason", "filter_marshal")
			return err
		}
	}
	if err := s.repo.InsertSearchEvent(ctx, employerID, query, filtersBytes, resultCount); err != nil {
		slog.Error("search.record_failed", "err", err, "employer_id", employerID)
		return err
	}
	slog.Info("search.recorded", "employer_id", employerID, "query", query, "result_count", resultCount)
	return nil
}

// CountProfileViewsForCandidate returns the number of employer profile views for a candidate.
func (s *EventsService) CountProfileViewsForCandidate(ctx context.Context, candidateID uuid.UUID) (int64, error) {
	return s.repo.CountProfileViewsForCandidate(ctx, candidateID)
}

// CountDistinctViewedCandidatesForEmployer returns the number of distinct candidates viewed by an employer.
func (s *EventsService) CountDistinctViewedCandidatesForEmployer(ctx context.Context, viewerID uuid.UUID) (int64, error) {
	return s.repo.CountDistinctViewedCandidatesForEmployer(ctx, viewerID)
}

// CountEmployerSearches returns the total number of searches by an employer.
func (s *EventsService) CountEmployerSearches(ctx context.Context, employerID uuid.UUID) (int64, error) {
	return s.repo.CountEmployerSearches(ctx, employerID)
}
