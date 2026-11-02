package auth

import (
	"context"
	"crypto/rsa"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"math/big"
	"net/http"
	"net/url"
	"sync"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

const jwksCacheTTL = 15 * time.Minute

// Verifier checks Clerk session tokens against a JWKS document.
// Public keys are cached. A missing key refreshes the cache once, which covers Clerk key rotation.
type Verifier struct {
	jwksURL string
	issuer  string
	parties map[string]struct{}
	client  *http.Client

	mu        sync.Mutex
	keys      map[string]*rsa.PublicKey
	fetchedAt time.Time
}

func NewVerifier(jwksURL, issuer string, parties []string) (*Verifier, error) {
	parsed, err := url.Parse(jwksURL)
	if err != nil {
		return nil, err
	}
	if parsed.Scheme != "https" && !isLocalHTTP(parsed) {
		return nil, fmt.Errorf("JWKS URL must use https")
	}
	if issuer == "" {
		return nil, fmt.Errorf("issuer is required")
	}
	allowed := make(map[string]struct{}, len(parties))
	for _, party := range parties {
		allowed[party] = struct{}{}
	}
	return &Verifier{
		jwksURL: jwksURL,
		issuer:  issuer,
		parties: allowed,
		client:  &http.Client{Timeout: 5 * time.Second},
		keys:    map[string]*rsa.PublicKey{},
	}, nil
}

func isLocalHTTP(parsed *url.URL) bool {
	if parsed.Scheme != "http" {
		return false
	}
	host := parsed.Hostname()
	return host == "localhost" || host == "127.0.0.1" || host == "::1"
}

func (v *Verifier) Verify(ctx context.Context, raw string) (Identity, error) {
	if raw == "" {
		return Identity{}, ErrUnauthenticated
	}
	if v.stale() {
		if err := v.refresh(ctx); err != nil && !v.hasKeys() {
			return Identity{}, fmt.Errorf("%w: jwks unavailable", ErrUnauthenticated)
		}
	}

	refreshed := false
	parser := jwt.NewParser(
		jwt.WithValidMethods([]string{jwt.SigningMethodRS256.Alg()}),
		jwt.WithIssuer(v.issuer),
		jwt.WithExpirationRequired(),
		jwt.WithLeeway(5*time.Second),
	)
	token, err := parser.Parse(raw, func(token *jwt.Token) (any, error) {
		kid, _ := token.Header["kid"].(string)
		if kid == "" {
			return nil, fmt.Errorf("token kid is missing")
		}
		if key, ok := v.key(kid); ok {
			return key, nil
		}
		if refreshed {
			return nil, fmt.Errorf("unknown signing key")
		}
		refreshed = true
		if err := v.refresh(ctx); err != nil {
			return nil, err
		}
		key, ok := v.key(kid)
		if !ok {
			return nil, fmt.Errorf("unknown signing key")
		}
		return key, nil
	})
	if err != nil {
		return Identity{}, fmt.Errorf("%w: %v", ErrUnauthenticated, err)
	}
	claims, ok := token.Claims.(jwt.MapClaims)
	if !ok {
		return Identity{}, ErrUnauthenticated
	}
	subject, _ := claims["sub"].(string)
	if subject == "" {
		return Identity{}, ErrUnauthenticated
	}
	if len(v.parties) > 0 {
		party, _ := claims["azp"].(string)
		if _, allowed := v.parties[party]; !allowed {
			return Identity{}, ErrUnauthenticated
		}
	}
	email, _ := claims["email"].(string)
	return Identity{ClerkUserID: subject, Email: email}, nil
}

func (v *Verifier) stale() bool {
	v.mu.Lock()
	defer v.mu.Unlock()
	return v.fetchedAt.IsZero() || time.Since(v.fetchedAt) > jwksCacheTTL
}

func (v *Verifier) hasKeys() bool {
	v.mu.Lock()
	defer v.mu.Unlock()
	return len(v.keys) > 0
}

func (v *Verifier) key(kid string) (*rsa.PublicKey, bool) {
	v.mu.Lock()
	defer v.mu.Unlock()
	key, ok := v.keys[kid]
	return key, ok
}

func (v *Verifier) refresh(ctx context.Context) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, v.jwksURL, nil)
	if err != nil {
		return err
	}
	res, err := v.client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("jwks status %d", res.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return err
	}
	var document struct {
		Keys []struct {
			Kid string `json:"kid"`
			Kty string `json:"kty"`
			N   string `json:"n"`
			E   string `json:"e"`
		} `json:"keys"`
	}
	if err := json.Unmarshal(body, &document); err != nil {
		return err
	}
	keys := make(map[string]*rsa.PublicKey, len(document.Keys))
	for _, jwk := range document.Keys {
		if jwk.Kty != "RSA" || jwk.Kid == "" {
			continue
		}
		pub, err := rsaPublicKey(jwk.N, jwk.E)
		if err != nil {
			slog.Warn("skip jwks key", "kid", jwk.Kid, "err", err)
			continue
		}
		keys[jwk.Kid] = pub
	}
	if len(keys) == 0 {
		return fmt.Errorf("jwks document contained no usable keys")
	}
	v.mu.Lock()
	v.keys = keys
	v.fetchedAt = time.Now()
	v.mu.Unlock()
	return nil
}

func rsaPublicKey(nValue, eValue string) (*rsa.PublicKey, error) {
	modulus, err := base64.RawURLEncoding.DecodeString(nValue)
	if err != nil {
		return nil, err
	}
	exponent, err := base64.RawURLEncoding.DecodeString(eValue)
	if err != nil {
		return nil, err
	}
	e := 0
	for _, b := range exponent {
		e = e<<8 + int(b)
	}
	if e < 2 {
		return nil, fmt.Errorf("invalid exponent")
	}
	return &rsa.PublicKey{N: new(big.Int).SetBytes(modulus), E: e}, nil
}
