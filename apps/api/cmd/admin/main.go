package main

import (
	"context"
	"flag"
	"fmt"
	"log/slog"
	"os"
	"os/signal"
	"syscall"
	"text/tabwriter"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"hrassistant/api/internal/clerk"
	"hrassistant/api/internal/config"
	db "hrassistant/api/internal/db/sqlc"
	"hrassistant/api/internal/envconfig"
	"hrassistant/api/internal/users"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	if len(os.Args) < 2 {
		usage()
		os.Exit(1)
	}

	cmd := os.Args[1]
	switch cmd {
	case "bootstrap":
		runBootstrap(os.Args[2:])
	case "list":
		runList(os.Args[2:])
	case "sync-metadata":
		runSyncMetadata(os.Args[2:])
	case "-h", "--help", "help":
		usage()
		os.Exit(0)
	default:
		fmt.Fprintf(os.Stderr, "unknown subcommand: %s\n", cmd)
		usage()
		os.Exit(1)
	}
}

func usage() {
	fmt.Fprintln(os.Stderr, "Usage: admin <command> [flags]")
	fmt.Fprintln(os.Stderr, "")
	fmt.Fprintln(os.Stderr, "Commands:")
	fmt.Fprintln(os.Stderr, "  bootstrap      Provision an initial administrator account and role")
	fmt.Fprintln(os.Stderr, "  list           List all users with the admin role")
	fmt.Fprintln(os.Stderr, "  sync-metadata  Backfill Clerk publicMetadata.adminRole for legacy admins")
}

func runBootstrap(args []string) {
	fs := flag.NewFlagSet("bootstrap", flag.ExitOnError)
	clerkUserID := fs.String("clerk-user-id", "", "Clerk user ID of the account to make admin (required)")
	email := fs.String("email", "", "Optional email address for the user")
	if err := fs.Parse(args); err != nil {
		os.Exit(1)
	}

	if *clerkUserID == "" {
		fmt.Fprintln(os.Stderr, "error: --clerk-user-id is required")
		fs.Usage()
		os.Exit(1)
	}

	if err := envconfig.LoadRootEnv(); err != nil {
		slog.Error("admin.bootstrap.failed", "err", err)
		os.Exit(1)
	}

	cfg, err := config.Load()
	if err != nil {
		slog.Error("admin.bootstrap.failed", "err", err)
		os.Exit(1)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		slog.Error("admin.bootstrap.failed", "err", err)
		os.Exit(1)
	}
	defer pool.Close()

	pingCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := pool.Ping(pingCtx); err != nil {
		slog.Error("admin.bootstrap.failed", "err", err)
		os.Exit(1)
	}

	queries := db.New(pool)
	pg := users.NewPostgres(pool, queries)
	userService := users.NewService(pg)
	userService.SetAdminAssigner(pg)

	var emailPtr *string
	if *email != "" {
		emailPtr = email
	}

	user, err := userService.AssignAdminRole(ctx, *clerkUserID, emailPtr)
	if err != nil {
		slog.Error("admin.bootstrap.failed", "err", err, "clerk_user_id", *clerkUserID)
		os.Exit(1)
	}

	if cfg.ClerkSecretKey == "" {
		slog.Warn("admin.bootstrap.metadata.skipped", "reason", "CLERK_SECRET_KEY not set", "clerk_user_id", user.ClerkUserID)
	} else {
		writer := clerk.NewHTTPMetadataWriter(cfg.ClerkSecretKey)
		if err := writer.Write(ctx, user.ClerkUserID, map[string]any{"adminRole": "admin"}); err != nil {
			slog.Warn("admin.bootstrap.metadata.failed", "err", err, "clerk_user_id", user.ClerkUserID)
		} else {
			slog.Info("admin.bootstrap.metadata.set", "clerk_user_id", user.ClerkUserID)
		}
	}

	fmt.Printf("Admin provisioned: user_id=%s, clerk_user_id=%s\n", user.ID, user.ClerkUserID)
	slog.Info("admin.bootstrap.succeeded", "clerk_user_id", *clerkUserID, "user_id", user.ID)
}

func runList(args []string) {
	fs := flag.NewFlagSet("list", flag.ExitOnError)
	if err := fs.Parse(args); err != nil {
		os.Exit(1)
	}

	if err := envconfig.LoadRootEnv(); err != nil {
		slog.Error("admin.list.failed", "err", err)
		os.Exit(1)
	}

	cfg, err := config.Load()
	if err != nil {
		slog.Error("admin.list.failed", "err", err)
		os.Exit(1)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		slog.Error("admin.list.failed", "err", err)
		os.Exit(1)
	}
	defer pool.Close()

	pingCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := pool.Ping(pingCtx); err != nil {
		slog.Error("admin.list.failed", "err", err)
		os.Exit(1)
	}

	queries := db.New(pool)
	rows, err := queries.ListAdminUsers(ctx)
	if err != nil {
		slog.Error("admin.list.failed", "err", err)
		os.Exit(1)
	}

	w := tabwriter.NewWriter(os.Stdout, 0, 0, 2, ' ', 0)
	fmt.Fprintln(w, "USER_ID\tCLERK_USER_ID\tEMAIL\tCREATED_AT")
	for _, r := range rows {
		email := ""
		if r.Email != nil {
			email = *r.Email
		}
		fmt.Fprintf(w, "%s\t%s\t%s\t%s\n", r.ID, r.ClerkUserID, email, r.CreatedAt.Time.Format(time.RFC3339))
	}
	if err := w.Flush(); err != nil {
		slog.Error("admin.list.failed", "err", err)
		os.Exit(1)
	}
}
func runSyncMetadata(args []string) {
	fs := flag.NewFlagSet("sync-metadata", flag.ExitOnError)
	dryRun := fs.Bool("dry-run", false, "List target admins without writing metadata")
	if err := fs.Parse(args); err != nil {
		os.Exit(1)
	}

	if err := envconfig.LoadRootEnv(); err != nil {
		slog.Error("admin.sync-metadata.failed", "err", err)
		os.Exit(1)
	}
	cfg, err := config.Load()
	if err != nil {
		slog.Error("admin.sync-metadata.failed", "err", err)
		os.Exit(1)
	}
	if cfg.ClerkSecretKey == "" {
		fmt.Fprintln(os.Stderr, "error: CLERK_SECRET_KEY is required for sync-metadata")
		os.Exit(1)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		slog.Error("admin.sync-metadata.failed", "err", err)
		os.Exit(1)
	}
	defer pool.Close()

	pingCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := pool.Ping(pingCtx); err != nil {
		slog.Error("admin.sync-metadata.failed", "err", err)
		os.Exit(1)
	}

	queries := db.New(pool)
	rows, err := queries.ListAdminUsers(ctx)
	if err != nil {
		slog.Error("admin.sync-metadata.failed", "err", err)
		os.Exit(1)
	}

	writer := clerk.NewHTTPMetadataWriter(cfg.ClerkSecretKey)
	succeeded, failed := 0, 0
	for _, r := range rows {
		if *dryRun {
			fmt.Printf("DRY-RUN target: user_id=%s clerk_user_id=%s\n", r.ID, r.ClerkUserID)
			continue
		}
		if err := writer.Write(ctx, r.ClerkUserID, map[string]any{"adminRole": "admin"}); err != nil {
			slog.Warn("admin.sync-metadata.user.failed", "err", err, "clerk_user_id", r.ClerkUserID)
			failed++
			continue
		}
		slog.Info("admin.sync-metadata.user.succeeded", "clerk_user_id", r.ClerkUserID)
		succeeded++
	}
	fmt.Printf("sync-metadata complete: total=%d succeeded=%d failed=%d\n", len(rows), succeeded, failed)
}
