package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5/middleware"

	"hrassistant/api/internal/clerk"
	"hrassistant/api/internal/httpapi/respond"
	"hrassistant/api/internal/users"
)

type adminRoleAssigner interface {
	AssignAdminRole(ctx context.Context, clerkUserID string, email *string) (users.User, error)
}

type adminProvisionRequest struct {
	ClerkUserID string `json:"clerkUserId"`
	Email       string `json:"email"`
}

type adminProvisionResponse struct {
	ID          string   `json:"id"`
	ClerkUserID string   `json:"clerkUserId"`
	Email       *string  `json:"email"`
	Roles       []string `json:"roles"`
}

func newAdminProvisionHandler(assigner adminRoleAssigner, writer clerk.MetadataWriter) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var req adminProvisionRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			respond.Error(w, http.StatusBadRequest, "invalid_request", "Invalid request", "The request body must be valid JSON.")
			return
		}
		if req.ClerkUserID == "" {
			respond.Error(w, http.StatusBadRequest, "invalid_request", "Invalid request", "clerkUserId is required.")
			return
		}

		var emailPtr *string
		if req.Email != "" {
			emailPtr = &req.Email
		}

		user, err := assigner.AssignAdminRole(r.Context(), req.ClerkUserID, emailPtr)
		if err != nil {
			if errors.Is(err, users.ErrInvalidRequest) {
				respond.Error(w, http.StatusBadRequest, "invalid_request", "Invalid request", "clerkUserId is required.")
				return
			}
			slog.Error("auth.admin.provisioning.failed", "err", err, "target_clerk_user_id", req.ClerkUserID, "request_id", middleware.GetReqID(r.Context()))
			respond.Error(w, http.StatusInternalServerError, "internal", "Internal error", "The admin role could not be granted.")
			return
		}

		callerID := ""
		if profile, ok := principalFrom(r.Context()); ok {
			callerID = profile.User.ClerkUserID
		}
		slog.Info("auth.admin.provisioning.granted", "caller_clerk_user_id", callerID, "target_clerk_user_id", req.ClerkUserID, "user_id", user.ID, "request_id", middleware.GetReqID(r.Context()))

		if writer != nil {
			if err := writer.Write(r.Context(), req.ClerkUserID, map[string]any{"adminRole": "admin"}); err != nil {
				slog.Warn("auth.admin.provisioning.metadata.failed", "err", err, "target_clerk_user_id", req.ClerkUserID, "request_id", middleware.GetReqID(r.Context()))
			} else {
				slog.Info("auth.admin.provisioning.metadata.set", "target_clerk_user_id", req.ClerkUserID, "request_id", middleware.GetReqID(r.Context()))
			}
		}

		respond.JSON(w, http.StatusCreated, adminProvisionResponse{
			ID:          user.ID.String(),
			ClerkUserID: user.ClerkUserID,
			Email:       user.Email,
			Roles:       []string{users.RoleAdmin},
		})
	}
}
