package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/google/uuid"

	"hrassistant/api/internal/httpapi/respond"
	"hrassistant/api/internal/marketplace"
)

type messageSender interface {
	Send(ctx context.Context, employerID, candidateID uuid.UUID, subject, body string) (marketplace.Message, error)
}

type messageLister interface {
	ListForCandidate(ctx context.Context, candidateID uuid.UUID, unreadOnly bool) ([]marketplace.MessageWithCounterpart, error)
	ListForEmployer(ctx context.Context, employerID uuid.UUID, unreadOnly bool) ([]marketplace.MessageWithCounterpart, error)
}

type messageUnreadCounter interface {
	GetUnreadCount(ctx context.Context, profileID uuid.UUID, role string) (int64, error)
}

type messageReader interface {
	MarkAsRead(ctx context.Context, messageID, recipientID uuid.UUID, recipientRole string) error
}

type messagesHandler struct {
	sender    messageSender
	lister    messageLister
	counter   messageUnreadCounter
	reader    messageReader
	employer  employerResolver
	candidate candidateResolver
}

type candidateResolver interface {
	GetByUserID(ctx context.Context, userID uuid.UUID) (marketplace.CandidateProfile, error)
}

func NewMessagesHandler(s messageSender, l messageLister, c messageUnreadCounter, r messageReader, er employerResolver, cr candidateResolver) *messagesHandler {
	return &messagesHandler{sender: s, lister: l, counter: c, reader: r, employer: er, candidate: cr}
}

type sendMessageRequest struct {
	CandidateID string `json:"candidateId"`
	Subject     string `json:"subject"`
	Body        string `json:"body"`
}

type sendMessageResponse struct {
	ID        string `json:"id"`
	CreatedAt string `json:"createdAt"`
}

func (h *messagesHandler) send(w http.ResponseWriter, r *http.Request) {
	reqID := middleware.GetReqID(r.Context())
	profile, ok := principalFrom(r.Context())
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
		return
	}

	var body sendMessageRequest
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		respond.InvalidBody(w, "The request body is not valid JSON.")
		return
	}
	candidateID, err := uuid.Parse(body.CandidateID)
	if err != nil {
		respond.InvalidBody(w, "The candidateId must be a valid UUID.")
		return
	}

	employer, err := h.employer.GetByUserID(r.Context(), profile.User.ID)
	if err != nil {
		respond.Error(w, http.StatusNotFound, "profile_not_found", "Employer profile not found", "The employer profile was not found.")
		return
	}

	msg, err := h.sender.Send(r.Context(), employer.ID, candidateID, body.Subject, body.Body)
	if err != nil {
		switch {
		case errors.Is(err, marketplace.ErrCandidateNotUnlocked):
			respond.Error(w, http.StatusForbidden, "candidate_not_unlocked", "Candidate not unlocked", "You must unlock this candidate's contact before sending a message.")
		case errors.Is(err, marketplace.ErrInvalidBody):
			respond.Error(w, http.StatusBadRequest, "invalid_body", "Invalid body", "The subject must be at most 200 characters.")
		case errors.Is(err, marketplace.ErrBodyTooLong):
			respond.Error(w, http.StatusBadRequest, "body_too_long", "Body too long", "The message body must be at most 5000 characters.")
		default:
			slog.Error("message.send_failed", "err", err, "request_id", reqID)
			respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "The message could not be sent.")
		}
		return
	}

	respond.JSON(w, http.StatusCreated, sendMessageResponse{
		ID:        msg.ID.String(),
		CreatedAt: msg.CreatedAt.UTC().Format("2006-01-02T15:04:05Z07:00"),
	})
}

type messageJSON struct {
	ID              string `json:"id"`
	CandidateID     string `json:"candidateId"`
	EmployerID      string `json:"employerId"`
	SenderRole      string `json:"senderRole"`
	Subject         string `json:"subject"`
	Body            string `json:"body"`
	Read            bool   `json:"read"`
	CreatedAt       string `json:"createdAt"`
	CounterpartName string `json:"counterpartName"`
}

type messagesListResponse struct {
	Messages []messageJSON `json:"messages"`
}

func (h *messagesHandler) list(w http.ResponseWriter, r *http.Request) {
	reqID := middleware.GetReqID(r.Context())
	profile, ok := principalFrom(r.Context())
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
		return
	}

	unreadOnly := r.URL.Query().Get("unread") == "true"
	role := r.URL.Query().Get("role")
	if role == "" {
		for _, rl := range profile.Roles {
			if rl == "employer" || rl == "candidate" {
				role = rl
				break
			}
		}
	}

	var messages []marketplace.MessageWithCounterpart
	var err error

	if role == "candidate" {
		candidate, cErr := h.candidate.GetByUserID(r.Context(), profile.User.ID)
		if cErr != nil {
			respond.Error(w, http.StatusNotFound, "profile_not_found", "Profile not found", "The candidate profile was not found.")
			return
		}
		messages, err = h.lister.ListForCandidate(r.Context(), candidate.ID, unreadOnly)
	} else {
		employer, eErr := h.employer.GetByUserID(r.Context(), profile.User.ID)
		if eErr != nil {
			respond.Error(w, http.StatusNotFound, "profile_not_found", "Profile not found", "The employer profile was not found.")
			return
		}
		messages, err = h.lister.ListForEmployer(r.Context(), employer.ID, unreadOnly)
	}

	if err != nil {
		slog.Error("message.list_failed", "err", err, "request_id", reqID)
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "The messages could not be loaded.")
		return
	}

	items := make([]messageJSON, 0, len(messages))
	for _, m := range messages {
		items = append(items, messageJSON{
			ID:              m.ID.String(),
			CandidateID:     m.CandidateID.String(),
			EmployerID:      m.EmployerID.String(),
			SenderRole:      m.SenderRole,
			Subject:         m.Subject,
			Body:            m.Body,
			Read:            m.Read,
			CreatedAt:       m.CreatedAt.UTC().Format("2006-01-02T15:04:05Z07:00"),
			CounterpartName: m.CounterpartName,
		})
	}
	respond.JSON(w, http.StatusOK, messagesListResponse{Messages: items})
}

type unreadCountResponse struct {
	Count int64 `json:"count"`
}

func (h *messagesHandler) getUnreadCount(w http.ResponseWriter, r *http.Request) {
	profile, ok := principalFrom(r.Context())
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
		return
	}

	role := ""
	for _, rl := range profile.Roles {
		if rl == "employer" || rl == "candidate" {
			role = rl
			break
		}
	}

	count, err := h.counter.GetUnreadCount(r.Context(), profile.User.ID, role)
	if err != nil {
		slog.Error("message.unread_count_failed", "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "The unread count could not be loaded.")
		return
	}
	respond.JSON(w, http.StatusOK, unreadCountResponse{Count: count})
}

func (h *messagesHandler) markAsRead(w http.ResponseWriter, r *http.Request) {
	reqID := middleware.GetReqID(r.Context())
	profile, ok := principalFrom(r.Context())
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
		return
	}

	idStr := chi.URLParam(r, "id")
	messageID, err := uuid.Parse(idStr)
	if err != nil {
		respond.InvalidID(w, "The message id must be a valid UUID.")
		return
	}

	role := ""
	for _, rl := range profile.Roles {
		if rl == "employer" || rl == "candidate" {
			role = rl
			break
		}
	}

	err = h.reader.MarkAsRead(r.Context(), messageID, profile.User.ID, role)
	if err != nil {
		switch {
		case errors.Is(err, marketplace.ErrNotFound):
			respond.Error(w, http.StatusNotFound, "message_not_found", "Message not found", "The message was not found.")
		case errors.Is(err, marketplace.ErrForbidden):
			respond.Error(w, http.StatusForbidden, "forbidden", "Forbidden", "You are not the recipient of this message.")
		default:
			slog.Error("message.mark_read_failed", "err", err, "request_id", reqID)
			respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "The message could not be updated.")
		}
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
