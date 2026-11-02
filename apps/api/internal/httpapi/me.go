package httpapi

import (
	"net/http"

	"hrassistant/api/internal/httpapi/respond"
)

func me(w http.ResponseWriter, r *http.Request) {
	profile, ok := principalFrom(r.Context())
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "A valid session token is required.")
		return
	}
	roles := profile.Roles
	if roles == nil {
		roles = []string{}
	}
	respond.JSON(w, http.StatusOK, meJSON{
		ID:          profile.User.ID.String(),
		ClerkUserID: profile.User.ClerkUserID,
		Email:       profile.User.Email,
		Status:      profile.User.Status,
		Roles:       roles,
	})
}

func adminPing(w http.ResponseWriter, _ *http.Request) {
	respond.JSON(w, http.StatusOK, map[string]bool{"ok": true})
}

type meJSON struct {
	ID          string   `json:"id"`
	ClerkUserID string   `json:"clerkUserId"`
	Email       *string  `json:"email"`
	Status      string   `json:"status"`
	Roles       []string `json:"roles"`
}
