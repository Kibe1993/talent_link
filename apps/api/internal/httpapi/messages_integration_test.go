package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	db "hrassistant/api/internal/db/sqlc"
	"hrassistant/api/internal/marketplace"
)

func TestMessagesIntegration(t *testing.T) {
	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("set TEST_DATABASE_URL to run integration tests")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatalf("failed to connect: %v", err)
	}
	defer pool.Close()

	if err := pool.Ping(ctx); err != nil {
		t.Fatalf("failed to ping: %v", err)
	}

	queries := db.New(pool)
	repo := marketplace.NewPostgres(queries)
	messagesSvc := marketplace.NewMessagesService(repo)

	employerID := uuid.New()
	candidateID := uuid.New()
	unlockedCandidateID := uuid.New()

	_, err = pool.Exec(ctx, `INSERT INTO employer_profiles (id, user_id, organization, county, about) VALUES ($1, $2, 'Test Corp', 'Nairobi', 'Test') ON CONFLICT DO NOTHING`, employerID, uuid.New())
	if err != nil {
		t.Fatalf("seed employer: %v", err)
	}

	_, err = pool.Exec(ctx, `INSERT INTO candidate_profiles (id, user_id, full_name, category, field, qualification, county, years, availability, visible, rate_label, bio, skills, phone, email) VALUES ($1, $2, 'Jane Doe', 'artisans', 'Plumbing', 'Certificate', 'Nairobi', 5, 'full-time', true, 'KES 500/day', 'Test bio', '{}', '0700123456', 'jane@test.com') ON CONFLICT DO NOTHING`, candidateID, uuid.New())
	if err != nil {
		t.Fatalf("seed candidate: %v", err)
	}

	_, err = pool.Exec(ctx, `INSERT INTO candidate_profiles (id, user_id, full_name, category, field, qualification, county, years, availability, visible, rate_label, bio, skills, phone, email) VALUES ($1, $2, 'John Doe', 'artisans', 'Electrical', 'Diploma', 'Mombasa', 3, 'part-time', true, 'KES 400/day', 'Test bio', '{}', '0700654321', 'john@test.com') ON CONFLICT DO NOTHING`, unlockedCandidateID, uuid.New())
	if err != nil {
		t.Fatalf("seed unlocked candidate: %v", err)
	}

	_, err = pool.Exec(ctx, `INSERT INTO unlocked_contacts (employer_id, candidate_id, unlocked_at) VALUES ($1, $2, NOW()) ON CONFLICT DO NOTHING`, employerID, unlockedCandidateID)
	if err != nil {
		t.Fatalf("seed unlocked contact: %v", err)
	}

	t.Run("send_to_unlocked_candidate_201", func(t *testing.T) {
		msg, err := messagesSvc.Send(ctx, employerID, unlockedCandidateID, "Test subject", "Test body")
		if err != nil {
			t.Fatalf("expected success, got: %v", err)
		}
		if msg.ID == uuid.Nil {
			t.Fatal("expected non-nil message ID")
		}
	})

	t.Run("send_to_non_unlocked_candidate_403", func(t *testing.T) {
		_, err := messagesSvc.Send(ctx, employerID, candidateID, "Test subject", "Test body")
		if err == nil {
			t.Fatal("expected error for non-unlocked candidate")
		}
	})

	t.Run("candidate_marks_read_204", func(t *testing.T) {
		msg, err := messagesSvc.Send(ctx, employerID, unlockedCandidateID, "Read test", "Body")
		if err != nil {
			t.Fatalf("seed message: %v", err)
		}
		candidateUserID := uuid.New()
		_, _ = pool.Exec(ctx, `UPDATE candidate_profiles SET user_id = $1 WHERE id = $2`, candidateUserID, unlockedCandidateID)

		err = messagesSvc.MarkAsRead(ctx, msg.ID, unlockedCandidateID, "candidate")
		if err != nil {
			t.Fatalf("expected success, got: %v", err)
		}
	})

	t.Run("non_recipient_marks_403", func(t *testing.T) {
		msg, err := messagesSvc.Send(ctx, employerID, unlockedCandidateID, "Forbidden test", "Body")
		if err != nil {
			t.Fatalf("seed message: %v", err)
		}
		otherID := uuid.New()
		err = messagesSvc.MarkAsRead(ctx, msg.ID, otherID, "candidate")
		if err == nil {
			t.Fatal("expected forbidden error for non-recipient")
		}
	})
}

func TestMessagesHandlerEndToEnd(t *testing.T) {
	employerID := uuid.New()
	candidateID := uuid.New()
	msgID := uuid.New()
	now := time.Now()

	sender := &mockMessageSender{result: marketplace.Message{ID: msgID, CreatedAt: now}}
	lister := &mockMessageLister{messages: []marketplace.MessageWithCounterpart{
		{Message: marketplace.Message{ID: msgID, EmployerID: employerID, CandidateID: candidateID, Subject: "Test", Body: "Hello", CreatedAt: now}, CounterpartName: "Jane Doe"},
	}}
	counter := &mockMessageUnreadCounter{count: 2}
	reader := &mockMessageReader{}
	er := &mockEmployerResolver{profile: marketplace.EmployerProfile{ID: employerID}}
	cr := &mockCandidateResolver{profile: marketplace.CandidateProfile{ID: candidateID}}
	h := NewMessagesHandler(sender, lister, counter, reader, er, cr)

	t.Run("send_201", func(t *testing.T) {
		body, _ := json.Marshal(sendMessageRequest{CandidateID: candidateID.String(), Subject: "Test", Body: "Hello"})
		r := httptest.NewRequest(http.MethodPost, "/v1/messages", bytes.NewReader(body))
		r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
		w := httptest.NewRecorder()
		h.send(w, r)
		if w.Code != http.StatusCreated {
			t.Fatalf("expected 201, got %d", w.Code)
		}
	})

	t.Run("list_200", func(t *testing.T) {
		r := httptest.NewRequest(http.MethodGet, "/v1/messages", nil)
		r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
		w := httptest.NewRecorder()
		h.list(w, r)
		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
		var resp messagesListResponse
		_ = json.Unmarshal(w.Body.Bytes(), &resp)
		if len(resp.Messages) != 1 {
			t.Fatalf("expected 1 message, got %d", len(resp.Messages))
		}
	})

	t.Run("unread_count_200", func(t *testing.T) {
		r := httptest.NewRequest(http.MethodGet, "/v1/messages/unread-count", nil)
		r = r.WithContext(withPrincipal(r.Context(), employerPrincipal()))
		w := httptest.NewRecorder()
		h.getUnreadCount(w, r)
		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
		var resp unreadCountResponse
		_ = json.Unmarshal(w.Body.Bytes(), &resp)
		if resp.Count != 2 {
			t.Fatalf("expected 2, got %d", resp.Count)
		}
	})

	t.Run("mark_read_204", func(t *testing.T) {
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
	})
}
