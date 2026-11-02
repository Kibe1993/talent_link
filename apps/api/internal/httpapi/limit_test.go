package httpapi

import (
	"testing"
	"time"
)

func TestLimiterBlocksTheRequestPastTheLimit(t *testing.T) {
	limiter := NewLimiter(2, time.Minute)
	now := time.Now()
	limiter.now = func() time.Time { return now }
	if !limiter.Allow("1.2.3.4:1") || !limiter.Allow("1.2.3.4:1") {
		t.Fatal("expected the first two requests to pass")
	}
	if limiter.Allow("1.2.3.4:1") {
		t.Fatal("expected the third request to be limited")
	}
	if !limiter.Allow("5.6.7.8:1") {
		t.Fatal("expected a different client to have its own limit")
	}
}
