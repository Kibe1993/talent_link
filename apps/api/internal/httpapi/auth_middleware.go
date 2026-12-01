package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5/middleware"

	"hrassistant/api/internal/auth"
	"hrassistant/api/internal/httpapi/respond"
	"hrassistant/api/internal/users"
)

type accountSyncer interface {
	Sync(ctx context.Context, identity auth.Identity) (users.Profile, error)
}

func authenticate(verifier auth.TokenVerifier, syncer accountSyncer) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if verifier == nil || syncer == nil {
				respond.Error(w, http.StatusServiceUnavailable, "auth_not_configured", "Authentication is not configured", "Set CLERK_JWKS_URL and CLERK_ISSUER, then restart the API.")
				return
			}
			token, ok := bearerToken(r.Header.Get("Authorization"))
			if !ok {
				respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
				return
			}
			identity, err := verifier.Verify(r.Context(), token)
			if err != nil {
				if errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
					slog.Info("auth.verify.canceled", "err", err, "request_id", middleware.GetReqID(r.Context()))
					respond.Error(w, 499, "client_closed", "Client closed request", "The client closed the connection during token verification.")
					return
				}
				respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
				return
			}
			profile, err := syncer.Sync(r.Context(), identity)
			if errors.Is(err, users.ErrInactive) {
				respond.Error(w, http.StatusForbidden, "account_inactive", "Account inactive", "This account cannot use HRAssistant.")
				return
			}
			if errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
				slog.Info("auth.sync.canceled", "err", err, "request_id", middleware.GetReqID(r.Context()))
				respond.Error(w, 499, "client_closed", "Client closed request", "The client closed the connection during account sync.")
				return
			}
			if err != nil {
				slog.Error("sync user", "err", err, "request_id", middleware.GetReqID(r.Context()))
				respond.Error(w, http.StatusInternalServerError, "internal", "Internal error", "The account could not be loaded.")
				return
			}
			next.ServeHTTP(w, r.WithContext(withPrincipal(r.Context(), profile)))
		})
	}
}

// optionalAuthenticate authenticates the caller if a token is present,
// but allows the request through without a principal for public endpoints.
// If a token IS present but invalid, the request is rejected with 401
// rather than silently downgrading to anonymous.
func optionalAuthenticate(verifier auth.TokenVerifier, syncer accountSyncer) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			token, ok := bearerToken(r.Header.Get("Authorization"))
			if !ok {
				next.ServeHTTP(w, r)
				return
			}
			if verifier == nil || syncer == nil {
				respond.Error(w, http.StatusServiceUnavailable, "auth_not_configured", "Authentication is not configured", "Set CLERK_JWKS_URL and CLERK_ISSUER, then restart the API.")
				return
			}
			identity, err := verifier.Verify(r.Context(), token)
			if err != nil {
				if errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
					slog.Info("auth.verify.canceled", "err", err, "request_id", middleware.GetReqID(r.Context()))
					respond.Error(w, 499, "client_closed", "Client closed request", "The client closed the connection during token verification.")
					return
				}
				respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
				return
			}
			profile, err := syncer.Sync(r.Context(), identity)
			if errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
				slog.Info("auth.sync.canceled", "err", err, "request_id", middleware.GetReqID(r.Context()))
				respond.Error(w, 499, "client_closed", "Client closed request", "The client closed the connection during account sync.")
				return
			}
			if err != nil {
				slog.Error("sync user (optional)", "err", err, "request_id", middleware.GetReqID(r.Context()))
				respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
				return
			}
			next.ServeHTTP(w, r.WithContext(withPrincipal(r.Context(), profile)))
		})
	}
}

func requireAdmin(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		profile, ok := principalFrom(r.Context())
		if !ok {
			slog.Warn("auth.admin.access.denied", "reason", "no_principal", "request_id", middleware.GetReqID(r.Context()))
			respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
			return
		}
		if err := users.Authorize(profile.Roles, users.RoleAdmin); err != nil {
			slog.Warn("auth.admin.access.denied", "reason", "missing_role", "clerk_user_id", profile.User.ClerkUserID, "request_id", middleware.GetReqID(r.Context()))
			respond.Error(w, http.StatusForbidden, "forbidden", "Forbidden", "This action requires role "+users.RoleAdmin+".")
			return
		}
		slog.Info("auth.admin.access.granted", "clerk_user_id", profile.User.ClerkUserID, "request_id", middleware.GetReqID(r.Context()))
		next.ServeHTTP(w, r)
	})
}

func bearerToken(header string) (string, bool) {
	scheme, token, ok := strings.Cut(header, " ")
	if !ok || !strings.EqualFold(scheme, "Bearer") || strings.TrimSpace(token) == "" {
		return "", false
	}
	return strings.TrimSpace(token), true
}
