package httpapi

import (
	"encoding/base64"
	"net/http"
	"strconv"
	"testing"
	"time"
)

func TestSvixVerifierAcceptsASignedEvent(t *testing.T) {
	secret := "whsec_" + base64.StdEncoding.EncodeToString([]byte("phase0-test-secret-value"))
	verifier, err := NewSvixVerifier(secret)
	if err != nil {
		t.Fatal(err)
	}
	payload := []byte(`{"type":"user.updated","data":{"id":"user_1"}}`)
	messageID := "msg_phase0"
	timestamp := time.Now()
	signature, err := verifier.webhook.Sign(messageID, timestamp, payload)
	if err != nil {
		t.Fatal(err)
	}
	headers := http.Header{}
	headers.Set("Svix-Id", messageID)
	headers.Set("Svix-Timestamp", strconv.FormatInt(timestamp.Unix(), 10))
	headers.Set("Svix-Signature", signature)
	if err := verifier.Verify(payload, headers); err != nil {
		t.Fatal(err)
	}
}

func TestSvixVerifierRejectsATamperedEvent(t *testing.T) {
	secret := "whsec_" + base64.StdEncoding.EncodeToString([]byte("phase0-test-secret-value"))
	verifier, err := NewSvixVerifier(secret)
	if err != nil {
		t.Fatal(err)
	}
	payload := []byte(`{"type":"user.updated","data":{"id":"user_1"}}`)
	messageID := "msg_phase0"
	timestamp := time.Now()
	signature, err := verifier.webhook.Sign(messageID, timestamp, payload)
	if err != nil {
		t.Fatal(err)
	}
	headers := http.Header{}
	headers.Set("Svix-Id", messageID)
	headers.Set("Svix-Timestamp", strconv.FormatInt(timestamp.Unix(), 10))
	headers.Set("Svix-Signature", signature)
	if err := verifier.Verify([]byte(`{"type":"user.deleted"}`), headers); err == nil {
		t.Fatal("expected a tampered payload to fail verification")
	}
}
