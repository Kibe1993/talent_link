package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"hrassistant/api/internal/marketplace"
)

type mockMessageSender struct {
	result marketplace.Message
	err    error
}

func (m *mockMessageSender) Send(_ context.Context, _, _ uuid.UUID, _, _ string) (marketplace.Message, error) {
	return m.result, m.err
}

type mockMessageLister struct {
	messages []marketplace.MessageWithCounterpart
	err      error
}

func (m *mockMessageLister) ListForCandidate(_ context.Context, _ uuid.UUID, _ bool) ([]marketplace.MessageWithCounterpart, error) {
	return m.messages, m.err
}

func (m *mockMessageLister) ListForEmployer(_ context.Context, _ uuid.UUID, _ bool) ([]marketplace.MessageWithCounterpart, error) {
	return m.messages, m.err
}

type mockMessageUnreadCounter struct {
	count int64
	err   error
}

func (m *mockMessageUnreadCounter) GetUnreadCount(_ context.Context, _ uuid.UUID, _ string) (int64, error) {
	return m.count, m.err
}

type mockMessageReader struct {
	err error
}

func (m *mockMessageReader) MarkAsRead(_ context.Context, _, _ uuid.UUID, _ string) error {
	return m.err
}

type mockCandidateResolver struct {
	profile marketplace.CandidateProfile
	err     error
}

func (m *mockCandidateResolver) GetByUserID(_ context.Context, _ uuid.UUID) (marketplace.CandidateProfile, error) {
	return m.profile, m.err
}

func newMessagesTestHandler(s *mockMessageSender, l *mockMessageLister, c *mockMessageUnreadCounter, r *mockMessageReader, er *mockEmployerResolver, cr *mockCandidateResolver) *messagesHandler {
	if s == nil {
		s = &mockMessageSender{}
	}
	if l == nil {
		l = &mockMessageLister{}
	}
	if c == nil {
		c = &mockMessageUnreadCounter{}
	}
	if r == nil {
		r = &mockMessageReader{}
	}
	if er == nil {
		er = &mockEmployerResolver{profile: marketplace.EmployerProfile{ID: uuid.New()}}
	}
	if cr == nil {
		cr = &mockCandidateResolver{profile: marketplace.CandidateProfile{ID: uuid.New()}}
	}
	return NewMessagesHandler(s, l, c, r, er, cr)
}

func TestSendSuccess(t *testing.T) {
	msgID := uuid.New()
	h := newMessagesTestHandler(&mockMessageSender{
		result: marketplace.Message{
			ID:        msgID,
			CreatedAt: time.Now(),
		},
	}, nil, nil, nil, nil, nil)
	body, _ := json.Marshal(sendMessageRequest{
		CandidateID: uuid.New().String(),
		Subject:     "Hello",
		Body:        "Test message",
	})
	r := httptest.NewRequest(http.MethodPost, "/v1/messages", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.send(w, r)
	if w.Code != http.StatusCreated {
		t.Fatalf("expected 201, got %d", w.Code)
	}
	var resp sendMessageResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode error: %v", err)
	}
	if resp.ID != msgID.String() {
		t.Fatalf("expected %s, got %s", msgID.String(), resp.ID)
	}
}

func TestSendCandidateNotUnlocked(t *testing.T) {
	h := newMessagesTestHandler(&mockMessageSender{err: marketplace.ErrCandidateNotUnlocked}, nil, nil, nil, nil, nil)
	body, _ := json.Marshal(sendMessageRequest{
		CandidateID: uuid.New().String(),
		Subject:     "Hello",
		Body:        "Test",
	})
	r := httptest.NewRequest(http.MethodPost, "/v1/messages", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.send(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403, got %d", w.Code)
	}
}

func TestSendSubjectTooLong(t *testing.T) {
	h := newMessagesTestHandler(&mockMessageSender{err: marketplace.ErrInvalidBody}, nil, nil, nil, nil, nil)
	body, _ := json.Marshal(sendMessageRequest{
		CandidateID: uuid.New().String(),
		Subject:     "x",
		Body:        "Test",
	})
	r := httptest.NewRequest(http.MethodPost, "/v1/messages", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.send(w, r)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", w.Code)
	}
}

func TestSendBodyTooLong(t *testing.T) {
	h := newMessagesTestHandler(&mockMessageSender{err: marketplace.ErrBodyTooLong}, nil, nil, nil, nil, nil)
	body, _ := json.Marshal(sendMessageRequest{
		CandidateID: uuid.New().String(),
		Subject:     "Hello",
		Body:        "Test",
	})
	r := httptest.NewRequest(http.MethodPost, "/v1/messages", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.send(w, r)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", w.Code)
	}
}

func TestSendInvalidJSON(t *testing.T) {
	h := newMessagesTestHandler(nil, nil, nil, nil, nil, nil)
	r := httptest.NewRequest(http.MethodPost, "/v1/messages", bytes.NewReader([]byte("not json")))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.send(w, r)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", w.Code)
	}
}

func TestSendInvalidCandidateID(t *testing.T) {
	h := newMessagesTestHandler(nil, nil, nil, nil, nil, nil)
	body, _ := json.Marshal(sendMessageRequest{
		CandidateID: "not-a-uuid",
		Subject:     "Hello",
		Body:        "Test",
	})
	r := httptest.NewRequest(http.MethodPost, "/v1/messages", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.send(w, r)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", w.Code)
	}
}

func TestSendEmployerProfileNotFound(t *testing.T) {
	h := newMessagesTestHandler(nil, nil, nil, nil, &mockEmployerResolver{err: errors.New("not found")}, nil)
	body, _ := json.Marshal(sendMessageRequest{
		CandidateID: uuid.New().String(),
		Subject:     "Hello",
		Body:        "Test",
	})
	r := httptest.NewRequest(http.MethodPost, "/v1/messages", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.send(w, r)
	if w.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", w.Code)
	}
}

func TestSendUnauthorized(t *testing.T) {
	h := newMessagesTestHandler(nil, nil, nil, nil, nil, nil)
	body, _ := json.Marshal(sendMessageRequest{
		CandidateID: uuid.New().String(),
		Subject:     "Hello",
		Body:        "Test",
	})
	r := httptest.NewRequest(http.MethodPost, "/v1/messages", bytes.NewReader(body))
	w := httptest.NewRecorder()
	h.send(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
}

func TestSendDatabaseError(t *testing.T) {
	h := newMessagesTestHandler(&mockMessageSender{err: errors.New("db down")}, nil, nil, nil, nil, nil)
	body, _ := json.Marshal(sendMessageRequest{
		CandidateID: uuid.New().String(),
		Subject:     "Hello",
		Body:        "Test",
	})
	r := httptest.NewRequest(http.MethodPost, "/v1/messages", bytes.NewReader(body))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.send(w, r)
	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503, got %d", w.Code)
	}
}

func TestListForEmployer(t *testing.T) {
	msgID := uuid.New()
	h := newMessagesTestHandler(nil, &mockMessageLister{
		messages: []marketplace.MessageWithCounterpart{
			{
				Message: marketplace.Message{
					ID:         msgID,
					SenderRole: "employer",
					Subject:    "Hello",
					Body:       "Test",
					Read:       false,
					CreatedAt:  time.Now(),
				},
				CounterpartName: "Jane Doe",
			},
		},
	}, nil, nil, nil, nil)
	r := httptest.NewRequest(http.MethodGet, "/v1/messages", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.list(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp messagesListResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode error: %v", err)
	}
	if len(resp.Messages) != 1 {
		t.Fatalf("expected 1 message, got %d", len(resp.Messages))
	}
	if resp.Messages[0].CounterpartName != "Jane Doe" {
		t.Fatalf("expected Jane Doe, got %s", resp.Messages[0].CounterpartName)
	}
}

func TestListForCandidate(t *testing.T) {
	h := newMessagesTestHandler(nil, &mockMessageLister{
		messages: []marketplace.MessageWithCounterpart{
			{Message: marketplace.Message{ID: uuid.New(), Subject: "Hi"}},
		},
	}, nil, nil, nil, nil)
	r := httptest.NewRequest(http.MethodGet, "/v1/messages", nil)
	r = r.WithContext(withPrincipal(r.Context(), candidatePrincipal()))
	w := httptest.NewRecorder()
	h.list(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp messagesListResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode error: %v", err)
	}
	if len(resp.Messages) != 1 {
		t.Fatalf("expected 1 message, got %d", len(resp.Messages))
	}
}

func TestListWithUnreadFilter(t *testing.T) {
	h := newMessagesTestHandler(nil, &mockMessageLister{
		messages: []marketplace.MessageWithCounterpart{},
	}, nil, nil, nil, nil)
	r := httptest.NewRequest(http.MethodGet, "/v1/messages?unread=true", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.list(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
}

func TestListEmployerProfileNotFound(t *testing.T) {
	h := newMessagesTestHandler(nil, nil, nil, nil, &mockEmployerResolver{err: errors.New("not found")}, nil)
	r := httptest.NewRequest(http.MethodGet, "/v1/messages", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.list(w, r)
	if w.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", w.Code)
	}
}

func TestListCandidateProfileNotFound(t *testing.T) {
	h := newMessagesTestHandler(nil, nil, nil, nil, nil, &mockCandidateResolver{err: errors.New("not found")})
	r := httptest.NewRequest(http.MethodGet, "/v1/messages?role=candidate", nil)
	r = r.WithContext(withPrincipal(r.Context(), candidatePrincipal()))
	w := httptest.NewRecorder()
	h.list(w, r)
	if w.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", w.Code)
	}
}

func TestListUnauthorized(t *testing.T) {
	h := newMessagesTestHandler(nil, nil, nil, nil, nil, nil)
	r := httptest.NewRequest(http.MethodGet, "/v1/messages", nil)
	w := httptest.NewRecorder()
	h.list(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
}

func TestListDatabaseError(t *testing.T) {
	h := newMessagesTestHandler(nil, &mockMessageLister{err: errors.New("db down")}, nil, nil, nil, nil)
	r := httptest.NewRequest(http.MethodGet, "/v1/messages", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.list(w, r)
	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503, got %d", w.Code)
	}
}

func TestListEmptyMessages(t *testing.T) {
	h := newMessagesTestHandler(nil, &mockMessageLister{messages: []marketplace.MessageWithCounterpart{}}, nil, nil, nil, nil)
	r := httptest.NewRequest(http.MethodGet, "/v1/messages", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.list(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp messagesListResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode error: %v", err)
	}
	if len(resp.Messages) != 0 {
		t.Fatalf("expected 0 messages, got %d", len(resp.Messages))
	}
}

func TestGetUnreadCountForCandidate(t *testing.T) {
	h := newMessagesTestHandler(nil, nil, &mockMessageUnreadCounter{count: 5}, nil, nil, nil)
	r := httptest.NewRequest(http.MethodGet, "/v1/messages/unread-count", nil)
	r = r.WithContext(withPrincipal(r.Context(), candidatePrincipal()))
	w := httptest.NewRecorder()
	h.getUnreadCount(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp unreadCountResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode error: %v", err)
	}
	if resp.Count != 5 {
		t.Fatalf("expected 5, got %d", resp.Count)
	}
}

func TestGetUnreadCountForEmployer(t *testing.T) {
	h := newMessagesTestHandler(nil, nil, &mockMessageUnreadCounter{count: 3}, nil, nil, nil)
	r := httptest.NewRequest(http.MethodGet, "/v1/messages/unread-count", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.getUnreadCount(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp unreadCountResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode error: %v", err)
	}
	if resp.Count != 3 {
		t.Fatalf("expected 3, got %d", resp.Count)
	}
}

func TestGetUnreadCountError(t *testing.T) {
	h := newMessagesTestHandler(nil, nil, &mockMessageUnreadCounter{err: errors.New("db down")}, nil, nil, nil)
	r := httptest.NewRequest(http.MethodGet, "/v1/messages/unread-count", nil)
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.getUnreadCount(w, r)
	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503, got %d", w.Code)
	}
}

func TestGetUnreadCountUnauthorized(t *testing.T) {
	h := newMessagesTestHandler(nil, nil, nil, nil, nil, nil)
	r := httptest.NewRequest(http.MethodGet, "/v1/messages/unread-count", nil)
	w := httptest.NewRecorder()
	h.getUnreadCount(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
}

func TestMarkAsReadSuccess(t *testing.T) {
	h := newMessagesTestHandler(nil, nil, nil, &mockMessageReader{}, nil, nil)
	msgID := uuid.New()
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("id", msgID.String())
	r := httptest.NewRequest(http.MethodPatch, "/v1/messages/"+msgID.String()+"/read", nil)
	r = r.WithContext(context.WithValue(r.Context(), chi.RouteCtxKey, rctx))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.markAsRead(w, r)
	if w.Code != http.StatusNoContent {
		t.Fatalf("expected 204, got %d", w.Code)
	}
}

func TestMarkAsReadNotFound(t *testing.T) {
	h := newMessagesTestHandler(nil, nil, nil, &mockMessageReader{err: marketplace.ErrNotFound}, nil, nil)
	msgID := uuid.New()
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("id", msgID.String())
	r := httptest.NewRequest(http.MethodPatch, "/v1/messages/"+msgID.String()+"/read", nil)
	r = r.WithContext(context.WithValue(r.Context(), chi.RouteCtxKey, rctx))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.markAsRead(w, r)
	if w.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", w.Code)
	}
}

func TestMarkAsReadForbidden(t *testing.T) {
	h := newMessagesTestHandler(nil, nil, nil, &mockMessageReader{err: marketplace.ErrForbidden}, nil, nil)
	msgID := uuid.New()
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("id", msgID.String())
	r := httptest.NewRequest(http.MethodPatch, "/v1/messages/"+msgID.String()+"/read", nil)
	r = r.WithContext(context.WithValue(r.Context(), chi.RouteCtxKey, rctx))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.markAsRead(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403, got %d", w.Code)
	}
}

func TestMarkAsReadInvalidID(t *testing.T) {
	h := newMessagesTestHandler(nil, nil, nil, nil, nil, nil)
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("id", "not-a-uuid")
	r := httptest.NewRequest(http.MethodPatch, "/v1/messages/not-a-uuid/read", nil)
	r = r.WithContext(context.WithValue(r.Context(), chi.RouteCtxKey, rctx))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.markAsRead(w, r)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", w.Code)
	}
}

func TestMarkAsReadUnauthorized(t *testing.T) {
	h := newMessagesTestHandler(nil, nil, nil, nil, nil, nil)
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("id", uuid.New().String())
	r := httptest.NewRequest(http.MethodPatch, "/v1/messages/"+uuid.New().String()+"/read", nil)
	r = r.WithContext(context.WithValue(r.Context(), chi.RouteCtxKey, rctx))
	w := httptest.NewRecorder()
	h.markAsRead(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
}

func TestMarkAsReadDatabaseError(t *testing.T) {
	h := newMessagesTestHandler(nil, nil, nil, &mockMessageReader{err: errors.New("db down")}, nil, nil)
	msgID := uuid.New()
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("id", msgID.String())
	r := httptest.NewRequest(http.MethodPatch, "/v1/messages/"+msgID.String()+"/read", nil)
	r = r.WithContext(context.WithValue(r.Context(), chi.RouteCtxKey, rctx))
	r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
	w := httptest.NewRecorder()
	h.markAsRead(w, r)
	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503, got %d", w.Code)
	}
}
