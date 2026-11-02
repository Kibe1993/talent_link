package auth

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"encoding/base64"
	"encoding/json"
	"math/big"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

func TestVerifierAcceptsSignedToken(t *testing.T) {
	key, server := jwksServer(t)
	defer server.Close()
	verifier, err := NewVerifier(server.URL, "https://clerk.example", []string{"http://localhost:3000"})
	if err != nil {
		t.Fatal(err)
	}
	raw := signToken(t, key, jwt.MapClaims{
		"sub":   "user_123",
		"iss":   "https://clerk.example",
		"azp":   "http://localhost:3000",
		"email": "ada@example.com",
		"exp":   time.Now().Add(time.Minute).Unix(),
	})
	identity, err := verifier.Verify(context.Background(), raw)
	if err != nil {
		t.Fatal(err)
	}
	if identity.ClerkUserID != "user_123" || identity.Email != "ada@example.com" {
		t.Fatalf("identity = %#v", identity)
	}
}

func TestVerifierRejectsWrongIssuer(t *testing.T) {
	key, server := jwksServer(t)
	defer server.Close()
	verifier, err := NewVerifier(server.URL, "https://clerk.example", nil)
	if err != nil {
		t.Fatal(err)
	}
	raw := signToken(t, key, jwt.MapClaims{
		"sub": "user_123",
		"iss": "https://attacker.example",
		"exp": time.Now().Add(time.Minute).Unix(),
	})
	if _, err := verifier.Verify(context.Background(), raw); err == nil {
		t.Fatal("expected issuer mismatch to fail")
	}
}

func TestVerifierRejectsExpiredToken(t *testing.T) {
	key, server := jwksServer(t)
	defer server.Close()
	verifier, err := NewVerifier(server.URL, "https://clerk.example", nil)
	if err != nil {
		t.Fatal(err)
	}
	raw := signToken(t, key, jwt.MapClaims{
		"sub": "user_123",
		"iss": "https://clerk.example",
		"exp": time.Now().Add(-time.Minute).Unix(),
	})
	if _, err := verifier.Verify(context.Background(), raw); err == nil {
		t.Fatal("expected expired token to fail")
	}
}

func TestVerifierRejectsUnexpectedParty(t *testing.T) {
	key, server := jwksServer(t)
	defer server.Close()
	verifier, err := NewVerifier(server.URL, "https://clerk.example", []string{"http://localhost:3000"})
	if err != nil {
		t.Fatal(err)
	}
	raw := signToken(t, key, jwt.MapClaims{
		"sub": "user_123",
		"iss": "https://clerk.example",
		"azp": "https://evil.example",
		"exp": time.Now().Add(time.Minute).Unix(),
	})
	if _, err := verifier.Verify(context.Background(), raw); err == nil {
		t.Fatal("expected azp mismatch to fail")
	}
}

func TestVerifierRejectsRemoteHTTPJWKS(t *testing.T) {
	if _, err := NewVerifier("http://keys.example/.well-known/jwks.json", "https://clerk.example", nil); err == nil {
		t.Fatal("expected non-local http JWKS URL to be rejected")
	}
}

func jwksServer(t *testing.T) (*rsa.PrivateKey, *httptest.Server) {
	t.Helper()
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	document := map[string]any{
		"keys": []map[string]string{{
			"kty": "RSA",
			"kid": "test-key",
			"use": "sig",
			"alg": "RS256",
			"n":   base64.RawURLEncoding.EncodeToString(key.N.Bytes()),
			"e":   base64.RawURLEncoding.EncodeToString(big.NewInt(int64(key.E)).Bytes()),
		}},
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if err := json.NewEncoder(w).Encode(document); err != nil {
			t.Errorf("encode jwks: %v", err)
		}
	}))
	return key, server
}

func signToken(t *testing.T, key *rsa.PrivateKey, claims jwt.MapClaims) string {
	t.Helper()
	token := jwt.NewWithClaims(jwt.SigningMethodRS256, claims)
	token.Header["kid"] = "test-key"
	signed, err := token.SignedString(key)
	if err != nil {
		t.Fatal(err)
	}
	return signed
}
