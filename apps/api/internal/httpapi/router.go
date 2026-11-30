package httpapi

import (
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"

	"hrassistant/api/internal/auth"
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
	WebOrigin       string
	DB              databasePinger
	Counties        countyLister
	Packages        packageLister
	Events          *eventsHandler
	Entitlements    *entitlementsHandler
	Candidates      *candidatesHandler
	Employers       *employersHandler
	Messages        *messagesHandler
	Verifier        auth.TokenVerifier
	Users           UserDirectory
	WebhookVerifier webhookVerifier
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
		AllowedMethods: []string{http.MethodGet, http.MethodPost, http.MethodPatch, http.MethodOptions},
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
			router.With(requireAdmin).Post("/admin/admins", newAdminProvisionHandler(deps.Users))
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
