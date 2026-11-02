package config

import (
	"testing"
)

func TestLoadRequiresDatabase(t *testing.T) {
	t.Setenv("DATABASE_URL", "")
	t.Setenv("API_PORT", "")
	t.Setenv("WEB_ORIGIN", "")
	t.Setenv("CLERK_JWKS_URL", "")
	t.Setenv("CLERK_ISSUER", "")
	if _, err := Load(); err == nil {
		t.Fatal("expected DATABASE_URL to be required")
	}
}

func TestLoadRejectsWildcardOrigin(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://localhost/hrassistant")
	t.Setenv("WEB_ORIGIN", "*")
	if _, err := Load(); err == nil {
		t.Fatal("expected wildcard origin to be rejected")
	}
}

func TestLoadAcceptsLocalDefaults(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://localhost/hrassistant?sslmode=disable")
	t.Setenv("API_PORT", "8080")
	t.Setenv("WEB_ORIGIN", "http://localhost:3000")
	t.Setenv("CLERK_JWKS_URL", "")
	t.Setenv("CLERK_ISSUER", "")
	t.Setenv("CLERK_AUTHORIZED_PARTIES", "http://localhost:3000, https://hrassistant.ke")
	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.Port != "8080" {
		t.Fatalf("port = %s", cfg.Port)
	}
	if len(cfg.ClerkAuthorizedParties) != 2 {
		t.Fatalf("parties = %#v", cfg.ClerkAuthorizedParties)
	}
}

func TestLoadRejectsPartialClerkConfig(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://localhost/hrassistant")
	t.Setenv("WEB_ORIGIN", "http://localhost:3000")
	t.Setenv("CLERK_JWKS_URL", "https://example.clerk.accounts.dev/.well-known/jwks.json")
	t.Setenv("CLERK_ISSUER", "")
	if _, err := Load(); err == nil {
		t.Fatal("expected issuer to be required when JWKS is set")
	}
}
