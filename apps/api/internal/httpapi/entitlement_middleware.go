package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5/middleware"
	"github.com/google/uuid"

	"hrassistant/api/internal/httpapi/respond"
)

// Entitlement is the active entitlement record stored in request context
// by requireEntitlement for downstream handlers.
type Entitlement struct {
	ID          uuid.UUID
	EmployerID  uuid.UUID
	UnlockLimit int
	UnlocksUsed int
	ExpiresAt   time.Time
}

// ErrEntitlementNotFound is returned by EntitlementChecker when no row matches.
var ErrEntitlementNotFound = errors.New("entitlement not found")

// EntitlementChecker abstracts the database reads required to enforce
// contact-unlock entitlements. The real implementation wraps *db.Queries.
type EntitlementChecker interface {
	EmployerIDByUserID(ctx context.Context, userID uuid.UUID) (uuid.UUID, error)
	ActiveEntitlement(ctx context.Context, employerID uuid.UUID) (Entitlement, error)
	ContactUnlocked(ctx context.Context, employerID, candidateID uuid.UUID) (bool, error)
}

type entitlementContextKey int

const entitlementKey entitlementContextKey = 1

func withEntitlement(ctx context.Context, ent Entitlement) context.Context {
	return context.WithValue(ctx, entitlementKey, ent)
}

// EntitlementFrom retrieves the entitlement set by requireEntitlement.
func EntitlementFrom(ctx context.Context) (Entitlement, bool) {
	ent, ok := ctx.Value(entitlementKey).(Entitlement)
	return ent, ok
}

// requireEntitlement gates a route on the authenticated employer holding an
// active entitlement AND having unlocked the candidate identified by
// candidateIDParam. The entitlement is stored in request context for the
// downstream handler. Database errors fail closed with 503.
func requireEntitlement(checker EntitlementChecker, candidateIDParam string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			reqID := middleware.GetReqID(r.Context())
			profile, ok := principalFrom(r.Context())
			if !ok {
				respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
				return
			}
			candidateID, ok := respond.ParseUUIDParam(r, candidateIDParam)
			if !ok {
				respond.InvalidID(w, "The candidate identifier is not a valid UUID.")
				return
			}
			employerID, err := checker.EmployerIDByUserID(r.Context(), profile.User.ID)
			if err != nil {
				if errors.Is(err, ErrEntitlementNotFound) {
					respond.Error(w, http.StatusForbidden, "no_active_entitlement", "No active entitlement", "The employer profile was not found.")
					return
				}
				slog.Error("entitlement.employer_lookup_failed", "err", err, "request_id", reqID)
				respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "The entitlement could not be verified.")
				return
			}
			ent, err := checker.ActiveEntitlement(r.Context(), employerID)
			if err != nil {
				if errors.Is(err, ErrEntitlementNotFound) {
					respond.Error(w, http.StatusForbidden, "no_active_entitlement", "No active entitlement", "The employer has no active entitlement.")
					return
				}
				slog.Error("entitlement.lookup_failed", "err", err, "request_id", reqID)
				respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "The entitlement could not be verified.")
				return
			}
			if ent.UnlockLimit != -1 && ent.UnlocksUsed >= ent.UnlockLimit {
				respond.Error(w, http.StatusForbidden, "unlock_limit_reached", "Unlock limit reached", "The entitlement has no remaining contact unlocks.")
				return
			}
			unlocked, err := checker.ContactUnlocked(r.Context(), employerID, candidateID)
			if err != nil {
				slog.Error("entitlement.unlock_check_failed", "err", err, "request_id", reqID)
				respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "The unlock status could not be verified.")
				return
			}
			if !unlocked {
				respond.Error(w, http.StatusForbidden, "candidate_not_unlocked", "Candidate not unlocked", "The employer has not unlocked this candidate's contact.")
				return
			}
			next.ServeHTTP(w, r.WithContext(withEntitlement(r.Context(), ent)))
		})
	}
}
