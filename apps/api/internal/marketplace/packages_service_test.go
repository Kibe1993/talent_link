package marketplace

import (
	"context"
	"errors"
	"testing"
)

type mockPackageRepo struct {
	packages []Package
	err      error
}

func (m *mockPackageRepo) ListActive(_ context.Context) ([]Package, error) {
	return m.packages, m.err
}

func TestPackagesServiceListReturnsPackages(t *testing.T) {
	repo := &mockPackageRepo{
		packages: []Package{
			{Name: "Bronze", Tier: "bronze"},
			{Name: "Silver", Tier: "silver"},
			{Name: "Gold", Tier: "gold"},
		},
	}
	svc := NewPackagesService(repo)
	got, err := svc.List(context.Background())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(got) != 3 {
		t.Fatalf("expected 3 packages, got %d", len(got))
	}
}

func TestPackagesServiceListEmptyReturnsEmptySlice(t *testing.T) {
	repo := &mockPackageRepo{packages: []Package{}}
	svc := NewPackagesService(repo)
	got, err := svc.List(context.Background())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(got) != 0 {
		t.Fatalf("expected 0 packages, got %d", len(got))
	}
}

func TestPackagesServiceListNilReturnsEmptySlice(t *testing.T) {
	repo := &mockPackageRepo{packages: nil}
	svc := NewPackagesService(repo)
	got, err := svc.List(context.Background())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got == nil {
		t.Fatal("expected non-nil empty slice, got nil")
	}
	if len(got) != 0 {
		t.Fatalf("expected 0 packages, got %d", len(got))
	}
}

func TestPackagesServiceListPropagatesError(t *testing.T) {
	repo := &mockPackageRepo{err: errors.New("connection refused")}
	svc := NewPackagesService(repo)
	_, err := svc.List(context.Background())
	if err == nil {
		t.Fatal("expected error to propagate")
	}
}

func TestTierFromName(t *testing.T) {
	cases := []struct{ in, want string }{
		{"Bronze", "bronze"},
		{"Silver", "silver"},
		{"Gold", "gold"},
	}
	for _, c := range cases {
		if got := tierFromName(c.in); got != c.want {
			t.Errorf("tierFromName(%q) = %q, want %q", c.in, got, c.want)
		}
	}
}
