package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5/middleware"

	"hrassistant/api/internal/httpapi/respond"
	"hrassistant/api/internal/users"
)

type webhookVerifier interface {
	Verify(payload []byte, headers http.Header) error
}

type webhookApplier interface {
	ApplyWebhook(ctx context.Context, eventID, eventType, clerkUserID, email string) error
}

func clerkWebhook(verifier webhookVerifier, usersSvc webhookApplier) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if verifier == nil || usersSvc == nil {
			respond.Error(w, http.StatusServiceUnavailable, "webhook_not_configured", "Webhook is not configured", "Set CLERK_WEBHOOK_SECRET and restart the API.")
			return
		}
		bodyReader := r.Body
		if bodyReader == nil {
			bodyReader = http.NoBody
		}
		body, err := io.ReadAll(http.MaxBytesReader(w, bodyReader, 1<<20))
		if err != nil {
			respond.Error(w, http.StatusBadRequest, "invalid_body", "Invalid body", "The webhook body could not be read.")
			return
		}
		if err := verifier.Verify(body, r.Header); err != nil {
			respond.Error(w, http.StatusUnauthorized, "invalid_webhook", "Invalid webhook", "The webhook signature could not be verified.")
			return
		}
		var payload struct {
			Type string `json:"type"`
			Data struct {
				ID                    string `json:"id"`
				PrimaryEmailAddressID string `json:"primary_email_address_id"`
				EmailAddresses        []struct {
					ID           string `json:"id"`
					EmailAddress string `json:"email_address"`
				} `json:"email_addresses"`
			} `json:"data"`
		}
		if err := json.Unmarshal(body, &payload); err != nil {
			respond.Error(w, http.StatusBadRequest, "invalid_event", "Invalid event", "The webhook JSON could not be read.")
			return
		}
		err = usersSvc.ApplyWebhook(r.Context(), r.Header.Get("Svix-Id"), payload.Type, payload.Data.ID, primaryEmail(payload.Data.PrimaryEmailAddressID, payload.Data.EmailAddresses))
		if errors.Is(err, users.ErrDuplicateEvent) {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		if errors.Is(err, users.ErrInvalidEvent) {
			respond.Error(w, http.StatusBadRequest, "invalid_event", "Invalid event", "The webhook is missing an id or user id.")
			return
		}
		if err != nil {
			slog.Error("clerk webhook", "err", err, "request_id", middleware.GetReqID(r.Context()))
			respond.Error(w, http.StatusInternalServerError, "internal", "Internal error", "The webhook could not be stored.")
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}
}

func primaryEmail(primaryID string, addresses []struct {
	ID           string `json:"id"`
	EmailAddress string `json:"email_address"`
}) string {
	for _, address := range addresses {
		if address.ID == primaryID && address.EmailAddress != "" {
			return address.EmailAddress
		}
	}
	for _, address := range addresses {
		if address.EmailAddress != "" {
			return address.EmailAddress
		}
	}
	return ""
}
