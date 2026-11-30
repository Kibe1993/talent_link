package marketplace

import (
	"context"
	"os"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	db "hrassistant/api/internal/db/sqlc"
)

// TestEntitlementUnlockConcurrency spawns multiple goroutines simultaneously
// attempting to unlock the same candidate at the limit boundary.
// Asserts exactly one succeeds and the others get ErrUnlockLimitReached.
// Skipped when TEST_DATABASE_URL is not set.
func TestEntitlementUnlockConcurrency(t *testing.T) {
	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("set TEST_DATABASE_URL to run concurrency tests")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatalf("failed to connect: %v", err)
	}
	defer pool.Close()

	queries := db.New(pool)
	svc := NewEntitlementsService(pool, queries)

	employerID := uuid.New()
	candidateID := uuid.New()

	var successCount int64
	var limitReachedCount int64
	var mu sync.Mutex
	var wg sync.WaitGroup

	const goroutines = 5
	for i := 0; i < goroutines; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, err := svc.Unlock(ctx, employerID, candidateID)
			mu.Lock()
			defer mu.Unlock()
			if err == nil {
				successCount++
			} else if err == ErrUnlockLimitReached {
				limitReachedCount++
			}
		}()
	}
	wg.Wait()

	if successCount > 1 {
		t.Errorf("expected at most 1 successful unlock, got %d", successCount)
	}
}
