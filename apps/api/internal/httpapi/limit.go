package httpapi

import (
	"net/http"
	"sync"
	"time"

	"hrassistant/api/internal/httpapi/respond"
)

// Limiter is a single-process sliding window. It is not shared across API servers.
type Limiter struct {
	mu      sync.Mutex
	hits    map[string][]time.Time
	limit   int
	window  time.Duration
	now     func() time.Time
	maxKeys int
}

func NewLimiter(limit int, window time.Duration) *Limiter {
	return &Limiter{
		hits:    map[string][]time.Time{},
		limit:   limit,
		window:  window,
		now:     time.Now,
		maxKeys: 10000,
	}
}

func (l *Limiter) Allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	cutoff := now.Add(-l.window)
	existing := l.hits[key]
	recent := make([]time.Time, 0, len(existing)+1)
	for _, hit := range existing {
		if hit.After(cutoff) {
			recent = append(recent, hit)
		}
	}
	if len(recent) >= l.limit {
		l.hits[key] = recent
		return false
	}
	if _, exists := l.hits[key]; !exists && len(l.hits) >= l.maxKeys {
		var oldestKey string
		var oldestHit time.Time
		first := true
		for k, hits := range l.hits {
			if len(hits) == 0 {
				delete(l.hits, k)
				continue
			}
			earliest := hits[0]
			if first || earliest.Before(oldestHit) {
				oldestKey = k
				oldestHit = earliest
				first = false
			}
		}
		if oldestKey != "" {
			delete(l.hits, oldestKey)
		}
	}
	l.hits[key] = append(recent, now)
	return true
}

func (l *Limiter) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !l.Allow(r.RemoteAddr) {
			w.Header().Set("Retry-After", "60")
			respond.Error(w, http.StatusTooManyRequests, "rate_limited", "Too many requests", "Wait a minute and try again.")
			return
		}
		next.ServeHTTP(w, r)
	})
}
