package auth

import (
	"context"
	"errors"
)

// Identity is the authenticated Clerk subject extracted from a session token.
// Email is empty when the session token does not carry an email claim.
type Identity struct {
	ClerkUserID string
	Email       string
}

var ErrUnauthenticated = errors.New("unauthenticated")

// TokenVerifier checks a bearer token and returns the Clerk identity.
type TokenVerifier interface {
	Verify(ctx context.Context, token string) (Identity, error)
}
