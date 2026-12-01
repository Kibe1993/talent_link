package config

import (
	"fmt"
	"net/url"
	"os"
	"strconv"
	"strings"
)

// Config is the process configuration loaded from the environment.
// The API refuses to start when the database URL or web origin is unusable.
type Config struct {
	Port                   string
	DatabaseURL            string
	WebOrigin              string
	ClerkJWKSURL           string
	ClerkIssuer            string
	ClerkAuthorizedParties []string
	ClerkWebhookSecret     string
	ClerkSecretKey         string
}

func Load() (Config, error) {
	cfg := Config{
		Port:                   getenv("PORT", getenv("API_PORT", "8080")),
		DatabaseURL:            strings.TrimSpace(os.Getenv("DATABASE_URL")),
		WebOrigin:              getenv("WEB_ORIGIN", "http://localhost:3000"),
		ClerkJWKSURL:           strings.TrimSpace(os.Getenv("CLERK_JWKS_URL")),
		ClerkIssuer:            strings.TrimSpace(os.Getenv("CLERK_ISSUER")),
		ClerkAuthorizedParties: splitCSV(os.Getenv("CLERK_AUTHORIZED_PARTIES")),
		ClerkWebhookSecret:     strings.TrimSpace(os.Getenv("CLERK_WEBHOOK_SECRET")),
		ClerkSecretKey:         strings.TrimSpace(os.Getenv("CLERK_SECRET_KEY")),
	}
	if _, err := strconv.Atoi(cfg.Port); err != nil {
		return Config{}, fmt.Errorf("API_PORT must be a number")
	}
	if cfg.DatabaseURL == "" {
		return Config{}, fmt.Errorf("DATABASE_URL is required — copy .env.example to .env and fill in real values, or set DATABASE_URL in the environment")
	}
	if err := validateDatabaseURL(cfg.DatabaseURL); err != nil {
		return Config{}, fmt.Errorf("DATABASE_URL: %w", err)
	}
	if err := validateOrigin(cfg.WebOrigin); err != nil {
		return Config{}, fmt.Errorf("WEB_ORIGIN: %w", err)
	}
	if cfg.ClerkJWKSURL != "" {
		if err := validateAbsoluteURL(cfg.ClerkJWKSURL); err != nil {
			return Config{}, fmt.Errorf("CLERK_JWKS_URL: %w", err)
		}
	}
	if (cfg.ClerkJWKSURL == "") != (cfg.ClerkIssuer == "") {
		return Config{}, fmt.Errorf("set both CLERK_JWKS_URL and CLERK_ISSUER, or leave both empty")
	}
	return cfg, nil
}

func getenv(key, fallback string) string {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return fallback
	}
	return value
}

func splitCSV(value string) []string {
	if strings.TrimSpace(value) == "" {
		return nil
	}
	parts := strings.Split(value, ",")
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		part = strings.TrimSpace(part)
		if part != "" {
			out = append(out, part)
		}
	}
	return out
}

func validateDatabaseURL(raw string) error {
	parsed, err := url.Parse(raw)
	if err != nil {
		return err
	}
	if parsed.Scheme != "postgres" && parsed.Scheme != "postgresql" {
		return fmt.Errorf("scheme must be postgres or postgresql")
	}
	host := parsed.Hostname()
	if host == "" {
		return fmt.Errorf("host is required")
	}
	// Neon offers a pooled host whose name contains "-pooler".
	// That pooler is PgBouncer in transaction mode. Goose migrations and
	// pgx prepared statements fail there, so Phase 0 uses the direct host.
	if strings.Contains(host, "-pooler") {
		return fmt.Errorf("use the direct Neon host, not the pooled host that contains -pooler")
	}
	if isLocalDatabaseHost(host) {
		return nil
	}
	switch parsed.Query().Get("sslmode") {
	case "require", "verify-ca", "verify-full":
		return nil
	default:
		return fmt.Errorf("a remote database must set sslmode=require")
	}
}

func isLocalDatabaseHost(host string) bool {
	return host == "localhost" || host == "127.0.0.1" || host == "::1"
}

func validateOrigin(origin string) error {
	parsed, err := url.Parse(origin)
	if err != nil {
		return err
	}
	if parsed.Scheme != "http" && parsed.Scheme != "https" {
		return fmt.Errorf("scheme must be http or https")
	}
	if parsed.Host == "" {
		return fmt.Errorf("host is required")
	}
	if parsed.Path != "" && parsed.Path != "/" {
		return fmt.Errorf("must be an origin without a path")
	}
	if parsed.RawQuery != "" || parsed.User != nil {
		return fmt.Errorf("must be an origin without credentials or a query")
	}
	return nil
}

func validateAbsoluteURL(raw string) error {
	parsed, err := url.Parse(raw)
	if err != nil {
		return err
	}
	if parsed.Scheme != "http" && parsed.Scheme != "https" {
		return fmt.Errorf("scheme must be http or https")
	}
	if parsed.Host == "" {
		return fmt.Errorf("host is required")
	}
	return nil
}
