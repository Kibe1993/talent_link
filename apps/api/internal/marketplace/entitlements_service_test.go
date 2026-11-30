package marketplace

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestComputeRemainingUnlimited(t *testing.T) {
	got := computeRemaining(-1, 9999)
	if got != nil {
		t.Fatalf("expected nil for unlimited, got %v", got)
	}
}

func TestComputeRemainingWithRemaining(t *testing.T) {
	got := computeRemaining(5, 2)
	if got == nil {
		t.Fatal("expected non-nil")
	}
	if *got != 3 {
		t.Fatalf("expected 3, got %d", *got)
	}
}

func TestComputeRemainingAtLimit(t *testing.T) {
	got := computeRemaining(5, 5)
	if got == nil {
		t.Fatal("expected non-nil")
	}
	if *got != 0 {
		t.Fatalf("expected 0, got %d", *got)
	}
}

func TestComputeRemainingOverLimit(t *testing.T) {
	got := computeRemaining(5, 7)
	if got == nil {
		t.Fatal("expected non-nil")
	}
	if *got != 0 {
		t.Fatalf("expected 0 (clamped), got %d", *got)
	}
}

func TestGetUsageMetricsLimited(t *testing.T) {
	svc := &EntitlementsService{}
	ent := Entitlement{
		UnlockLimit: 5,
		UnlocksUsed: 2,
		ExpiresAt:   time.Now().Add(30 * 24 * time.Hour),
	}
	m := svc.GetUsageMetrics(context.Background(), ent)
	if m.UnlocksRemaining == nil {
		t.Fatal("expected non-nil remaining")
	}
	if *m.UnlocksRemaining != 3 {
		t.Fatalf("expected 3 remaining, got %d", *m.UnlocksRemaining)
	}
	if m.DaysRemaining < 29 || m.DaysRemaining > 30 {
		t.Fatalf("expected ~30 days remaining, got %d", m.DaysRemaining)
	}
}

func TestGetUsageMetricsUnlimited(t *testing.T) {
	svc := &EntitlementsService{}
	ent := Entitlement{
		UnlockLimit: -1,
		UnlocksUsed: 9999,
		ExpiresAt:   time.Now().Add(180 * 24 * time.Hour),
	}
	m := svc.GetUsageMetrics(context.Background(), ent)
	if m.UnlocksRemaining != nil {
		t.Fatalf("expected nil for unlimited, got %v", m.UnlocksRemaining)
	}
}

func TestGetUsageMetricsExpired(t *testing.T) {
	svc := &EntitlementsService{}
	ent := Entitlement{
		UnlockLimit: 5,
		UnlocksUsed: 2,
		ExpiresAt:   time.Now().Add(-24 * time.Hour),
	}
	m := svc.GetUsageMetrics(context.Background(), ent)
	if m.DaysRemaining != 0 {
		t.Fatalf("expected 0 days for expired entitlement, got %d", m.DaysRemaining)
	}
}

func TestEntitlementsServiceIntegrationSkipsWithoutDB(t *testing.T) {
	if testing.Short() {
		t.Skip("skipping integration test in short mode")
	}
	_ = uuid.New()
}
