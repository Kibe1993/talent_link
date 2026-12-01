package httpapi

import (
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"

	"hrassistant/api/internal/auth"
	"hrassistant/api/internal/clerk"
	"hrassistant/api/internal/marketplace"
)

// UserDirectory loads the signed-in account, applies Clerk webhook changes,
// and provisions admin roles for authorized operators.
type UserDirectory interface {
	accountSyncer
	webhookApplier
	adminRoleAssigner
}

// Dependencies are the services the router can call.
// A nil verifier or webhook checker fails closed with 503.
type Dependencies struct {
	WebOrigin           string
	DB                  databasePinger
	Counties            countyLister
	Packages            packageLister
	Events              *eventsHandler
	Entitlements        *entitlementsHandler
	Candidates          *candidatesHandler
	Employers           *employersHandler
	Messages            *messagesHandler
	Verifier            auth.TokenVerifier
	Users               UserDirectory
	WebhookVerifier     webhookVerifier
	AdminService        *marketplace.AdminService
	Admin               *adminHandler
	ClerkMetadataWriter clerk.MetadataWriter
}

func NewRouter(deps Dependencies) http.Handler {
	router := chi.NewRouter()
	router.Use(middleware.RequestID)
	router.Use(middleware.RealIP)
	router.Use(middleware.Recoverer)
	router.Use(securityHeaders)
	router.Use(requestLogger)
	router.Use(cors.Handler(cors.Options{
		AllowedOrigins: []string{deps.WebOrigin},
		AllowedMethods: []string{http.MethodGet, http.MethodPost, http.MethodPatch, http.MethodDelete, http.MethodOptions},
		AllowedHeaders: []string{"Accept", "Authorization", "Content-Type", "Svix-Id", "Svix-Timestamp", "Svix-Signature"},
		MaxAge:         300,
	}))

	router.Get("/health", health)
	router.Get("/ready", ready(deps.DB))

	authLimit := NewLimiter(30, time.Minute)
	webhookLimit := NewLimiter(60, time.Minute)

	router.Route("/v1", func(router chi.Router) {
		router.Get("/health", health)
		router.Get("/counties", listCounties(deps.Counties))
		router.Get("/packages", newPackagesHandler(deps.Packages).list)
		router.With(optionalAuthenticate(deps.Verifier, deps.Users)).Get("/candidates/{id}", deps.Candidates.getByID)
		router.Group(func(router chi.Router) {
			router.Use(authLimit.Middleware)
			router.Use(authenticate(deps.Verifier, deps.Users))
			router.Get("/me", me)
			router.With(requireAdmin).Get("/admin/ping", adminPing)
			router.With(requireAdmin).Post("/admin/admins", newAdminProvisionHandler(deps.Users, deps.ClerkMetadataWriter))
			if deps.Admin != nil {
				admin := router.With(requireAdmin)
				admin.Get("/admin/stats", deps.Admin.stats)
				admin.Get("/admin/activity", deps.Admin.activity)
				admin.Get("/admin/candidates", deps.Admin.listCandidates)
				admin.Get("/admin/candidates/{id}", deps.Admin.getCandidate)
				admin.Patch("/admin/candidates/{id}/verify", deps.Admin.verifyCandidate)
				admin.Patch("/admin/candidates/{id}/suspend", deps.Admin.suspendCandidate)
				admin.Patch("/admin/candidates/{id}/activate", deps.Admin.activateCandidate)
				admin.Delete("/admin/candidates/{id}", deps.Admin.deleteCandidate)
				admin.Get("/admin/employers", deps.Admin.listEmployers)
				admin.Get("/admin/employers/{id}", deps.Admin.getEmployer)
				admin.Patch("/admin/employers/{id}/suspend", deps.Admin.suspendEmployer)
				admin.Patch("/admin/employers/{id}/activate", deps.Admin.activateEmployer)
				admin.Get("/admin/verification-queue", deps.Admin.listVerificationQueue)
				admin.Patch("/admin/verification/{id}", deps.Admin.decideVerification)
				admin.Get("/admin/payments", deps.Admin.listPayments)
				admin.Post("/admin/payments/{id}/refund", deps.Admin.refundPayment)
				admin.Get("/admin/packages", deps.Admin.listPackages)
				admin.Post("/admin/packages", deps.Admin.createPackage)
				admin.Patch("/admin/packages/{id}", deps.Admin.updatePackage)
				admin.Delete("/admin/packages/{id}", deps.Admin.deletePackage)
				admin.Get("/admin/categories", deps.Admin.listCategories)
				admin.Post("/admin/categories", deps.Admin.createCategory)
				admin.Patch("/admin/categories/{id}", deps.Admin.updateCategory)
				admin.Delete("/admin/categories/{id}", deps.Admin.deleteCategory)
				admin.Get("/admin/audit-log", deps.Admin.listAuditLog)
			}
			router.With(requireRole("candidate")).Get("/candidates/dashboard", deps.Candidates.getDashboard)
			router.With(requireRole("employer")).Post("/events/profile-view", deps.Events.recordProfileView)
			router.With(requireRole("employer")).Post("/events/search", deps.Events.recordSearch)
			router.With(requireRole("employer")).Post("/entitlements/unlock", deps.Entitlements.unlock)
			router.With(requireRole("employer")).Get("/entitlements/active", deps.Entitlements.getActive)
			router.With(requireRole("employer")).Get("/entitlements/unlocked", deps.Entitlements.listUnlocked)
			router.With(requireRole("employer")).Get("/employers/dashboard", deps.Employers.getDashboard)
			router.With(requireRole("employer")).Get("/employers/analytics", deps.Employers.getAnalytics)
			router.With(requireRole("employer")).Get("/employers/analytics/trends", deps.Employers.getTrends)
			router.With(requireRole("employer")).Post("/messages", deps.Messages.send)
			router.Get("/messages", deps.Messages.list)
			router.Get("/messages/unread-count", deps.Messages.getUnreadCount)
			router.Patch("/messages/{id}/read", deps.Messages.markAsRead)
		})
		router.With(webhookLimit.Middleware).Post("/webhooks/clerk", clerkWebhook(deps.WebhookVerifier, deps.Users))
	})
	return router
}
