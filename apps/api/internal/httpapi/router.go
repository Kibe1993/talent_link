package httpapi

import (
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"

	"hrassistant/api/internal/auth"
)

// UserDirectory loads the signed-in account and applies Clerk webhook changes.
type UserDirectory interface {
	accountSyncer
	webhookApplier
}

// Dependencies are the services the router can call.
// A nil verifier or webhook checker fails closed with 503.
type Dependencies struct {
	WebOrigin       string
	DB              databasePinger
	Counties        countyLister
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
		AllowedMethods: []string{http.MethodGet, http.MethodPost, http.MethodOptions},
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
		router.Group(func(router chi.Router) {
			router.Use(authLimit.Middleware)
			router.Use(authenticate(deps.Verifier, deps.Users))
			router.Get("/me", me)
			router.With(requireAdmin).Get("/admin/ping", adminPing)
		})
		router.With(webhookLimit.Middleware).Post("/webhooks/clerk", clerkWebhook(deps.WebhookVerifier, deps.Users))
	})
	return router
}
