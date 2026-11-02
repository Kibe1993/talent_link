package httpapi

import (
	"context"

	"hrassistant/api/internal/users"
)

type contextKey int

const principalKey contextKey = 1

func withPrincipal(ctx context.Context, profile users.Profile) context.Context {
	return context.WithValue(ctx, principalKey, profile)
}

func principalFrom(ctx context.Context) (users.Profile, bool) {
	profile, ok := ctx.Value(principalKey).(users.Profile)
	return profile, ok
}
