package httpapi

import (
	"fmt"
	"net/http"

	svix "github.com/svix/svix-webhooks/go"
)

// SvixVerifier checks Clerk webhook signatures.
type SvixVerifier struct {
	webhook *svix.Webhook
}

func NewSvixVerifier(secret string) (*SvixVerifier, error) {
	webhook, err := svix.NewWebhook(secret)
	if err != nil {
		return nil, fmt.Errorf("clerk webhook secret: %w", err)
	}
	return &SvixVerifier{webhook: webhook}, nil
}

func (v *SvixVerifier) Verify(payload []byte, headers http.Header) error {
	return v.webhook.Verify(payload, headers)
}
