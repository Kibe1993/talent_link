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
	fmt.Fprintln(os.Stderr, "  bootstrap  Provision an initial administrator account and role")
	fmt.Fprintln(os.Stderr, "  list       List all users with the admin role")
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
