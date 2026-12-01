package clerk

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"time"
)

type MetadataWriter interface {
	Write(ctx context.Context, clerkUserID string, publicMetadata map[string]any) error
}

type HTTPMetadataWriter struct {
	secretKey string
	baseURL   string
	client    *http.Client
}

func NewHTTPMetadataWriter(secretKey string) *HTTPMetadataWriter {
	return &HTTPMetadataWriter{
		secretKey: secretKey,
		baseURL:   "https://api.clerk.com",
		client:    &http.Client{Timeout: 10 * time.Second},
	}
}

func (w *HTTPMetadataWriter) Write(ctx context.Context, clerkUserID string, publicMetadata map[string]any) error {
	body, err := json.Marshal(map[string]any{"publicMetadata": publicMetadata})
	if err != nil {
		return fmt.Errorf("marshal metadata: %w", err)
	}
	url := fmt.Sprintf("%s/v1/users/%s/metadata", w.baseURL, clerkUserID)
	req, err := http.NewRequestWithContext(ctx, http.MethodPatch, url, bytes.NewReader(body))
	if err != nil {
		return fmt.Errorf("build request: %w", err)
	}
	req.Header.Set("Authorization", "Bearer "+w.secretKey)
	req.Header.Set("Content-Type", "application/json")
	resp, err := w.client.Do(req)
	if err != nil {
		return fmt.Errorf("clerk metadata write: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("clerk metadata write: status %d", resp.StatusCode)
	}
	return nil
}
