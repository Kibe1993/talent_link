package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"hrassistant/api/internal/auth"
	"hrassistant/api/internal/clerk"
	"hrassistant/api/internal/config"
	"hrassistant/api/internal/counties"
	db "hrassistant/api/internal/db/sqlc"
	"hrassistant/api/internal/envconfig"
	"hrassistant/api/internal/httpapi"
	"hrassistant/api/internal/marketplace"
	"hrassistant/api/internal/users"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)
	if err := run(); err != nil {
		slog.Error("api stopped", "err", err)
		os.Exit(1)
	}
}

func run() error {
	if err := envconfig.LoadRootEnv(); err != nil {
		return err
	}

	cfg, err := config.Load()
	if err != nil {
		return err
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	pingCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := pool.Ping(pingCtx); err != nil {
		return err
	}

	queries := db.New(pool)
	pg := users.NewPostgres(pool, queries)
	userService := users.NewService(pg)
	userService.SetAdminAssigner(pg)
	marketplaceRepo := marketplace.NewPostgres(queries)
	packagesService := marketplace.NewPackagesService(marketplaceRepo)
	eventsService := marketplace.NewEventsService(marketplaceRepo)
	employersService := marketplace.NewEmployersService(marketplaceRepo, eventsService)
	candidatesService := marketplace.NewCandidatesService(marketplaceRepo, eventsService, marketplaceRepo)
	eventsHandler := httpapi.NewEventsHandler(eventsService, eventsService, employersService)
	entitlementsService := marketplace.NewEntitlementsService(pool, queries)
	entitlementsHandler := httpapi.NewEntitlementsHandler(entitlementsService, entitlementsService, entitlementsService, employersService)
	candidatesHandler := httpapi.NewCandidatesHandler(candidatesService, candidatesService, eventsService)
	employersHandler := httpapi.NewEmployersHandler(employersService, employersService, employersService)
	messagesService := marketplace.NewMessagesService(marketplaceRepo)
	messagesHandler := httpapi.NewMessagesHandler(messagesService, messagesService, messagesService, messagesService, employersService, candidatesService)

	var _ marketplace.AdminRepository = marketplaceRepo
	var _ marketplace.AuditWriter = marketplaceRepo
	adminService := marketplace.NewAdminService(pool, queries, marketplaceRepo, marketplaceRepo)
	adminHandler := httpapi.NewAdminHandler(adminService)

	var verifier auth.TokenVerifier
	if cfg.ClerkJWKSURL != "" {
		parsed, err := auth.NewVerifier(cfg.ClerkJWKSURL, cfg.ClerkIssuer, cfg.ClerkAuthorizedParties)
		if err != nil {
			return err
		}
		verifier = parsed
		slog.Info("clerk jwt verification enabled")
	} else {
		slog.Warn("clerk jwt verification disabled")
	}

	deps := httpapi.Dependencies{
		WebOrigin:    cfg.WebOrigin,
		DB:           pool,
		Counties:     counties.NewPostgres(queries),
		Packages:     packagesService,
		Events:       eventsHandler,
		Entitlements: entitlementsHandler,
		Candidates:   candidatesHandler,
		Employers:    employersHandler,
		Messages:     messagesHandler,
		Verifier:     verifier,
		Users:        userService,
		AdminService: adminService,
		Admin:        adminHandler,
	}
	if cfg.ClerkWebhookSecret != "" {
		webhookVerifier, err := httpapi.NewSvixVerifier(cfg.ClerkWebhookSecret)
		if err != nil {
			return err
		}
		deps.WebhookVerifier = webhookVerifier
		slog.Info("clerk webhook verification enabled")
	} else {
		slog.Warn("clerk webhook verification disabled")
	}

	if cfg.ClerkSecretKey != "" {
		deps.ClerkMetadataWriter = clerk.NewHTTPMetadataWriter(cfg.ClerkSecretKey)
		slog.Info("clerk metadata writer enabled")
	} else {
		slog.Warn("clerk metadata writer disabled")
	}

	server := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           httpapi.NewRouter(deps),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() {
		slog.Info("api listening", "addr", server.Addr)
		err := server.ListenAndServe()
		if err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
		close(errCh)
	}()

	select {
	case <-ctx.Done():
		shutdownCtx, cancelShutdown := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancelShutdown()
		return server.Shutdown(shutdownCtx)
	case err := <-errCh:
		return err
	}
}
