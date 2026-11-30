package httpapi

import (
	"net/http"

	"hrassistant/api/internal/httpapi/respond"
	"hrassistant/api/internal/users"
)

func requireRole(requiredRole string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			profile, ok := principalFrom(r.Context())
			if !ok {
				respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
				return
			}
			if err := users.Authorize(profile.Roles, requiredRole); err != nil {
				respond.Error(w, http.StatusForbidden, "forbidden", "Forbidden", "This action requires role "+requiredRole+".")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
