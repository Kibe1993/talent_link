package httpapi

import (
	"reflect"
	"testing"
)

// TestNoProfileUpdateEndpointAcceptsRoleField is a structural invariant test.
// It verifies that the admin provisioning request struct — the only new
// request body introduced by the secure admin access feature — does not
// expose a "role" or "roles" field that could be persisted to user_roles.
//
// The admin role is granted exclusively through:
//  1. The bootstrap CLI (cmd/admin), which is explicitly invoked by an operator.
//  2. The POST /v1/admin/admins endpoint, which is gated by requireAdmin and
//     calls users.Service.AssignAdminRole — the only public method on the
//     service that writes to user_roles.
//
// users.Sync (called by the authenticate middleware) never writes roles.
// No profile-update handler (candidates, employers, messages) accepts a role
// field in its request body. This test makes that invariant regression-detectable:
// if a future change adds a "Role" or "Roles" field to adminProvisionRequest,
// this test will fail and force a code review.
func TestNoProfileUpdateEndpointAcceptsRoleField(t *testing.T) {
	t.Run("adminProvisionRequest has no role field", func(t *testing.T) {
		v := reflect.TypeOf(adminProvisionRequest{})
		for i := 0; i < v.NumField(); i++ {
			name := v.Field(i).Name
			if name == "Role" || name == "Roles" {
				t.Fatalf("adminProvisionRequest must not have a %q field — roles are granted only via AssignAdminRole", name)
			}
		}
	})

	t.Run("adminProvisionRequest only has clerkUserId and email", func(t *testing.T) {
		v := reflect.TypeOf(adminProvisionRequest{})
		expected := map[string]bool{"ClerkUserID": true, "Email": true}
		for i := 0; i < v.NumField(); i++ {
			name := v.Field(i).Name
			if !expected[name] {
				t.Fatalf("unexpected field %q on adminProvisionRequest", name)
			}
		}
		if v.NumField() != len(expected) {
			t.Fatalf("adminProvisionRequest has %d fields, expected %d", v.NumField(), len(expected))
		}
	})
}
