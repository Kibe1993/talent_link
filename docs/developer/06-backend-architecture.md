# Backend architecture

The Go module path is `hrassistant/api`. The runnable package is `apps/api/cmd/api`. `go run ./cmd/api` only works when the working directory is `apps/api`, because that directory contains `go.mod` and because godotenv loads `.env` from the working directory.

## Initialization

`main` calls `run`:

1. `godotenv.Load()` ignores a missing file. Production can inject variables without a file.
2. `config.Load` requires `DATABASE_URL`, a numeric port, a usable `WEB_ORIGIN`, and paired Clerk URL and issuer.
3. `pgxpool.New` then `Ping`. The pool is closed on shutdown.
4. `db.New(pool)` is the sqlc `Queries` value.
5. `users.NewService` wraps `users.NewPostgres`.
6. Optional Clerk verifier and Svix webhook verifier.
7. `http.Server` with read and write timeouts and `httpapi.NewRouter`.

## Layers

| Layer | Package | Responsibility |
| --- | --- | --- |
| HTTP | `internal/httpapi` | Status codes, JSON, middleware |
| Auth | `internal/auth` | JWKS fetch and JWT checks |
| Users | `internal/users` | Find or create a user from a Clerk id, apply webhook events |
| Counties | `internal/counties` | List counties through sqlc |
| SQL | `internal/db/sqlc` | Generated, do not edit by hand |

There is no service for profiles or payments. Those stay in the website.

## Adding a Go feature

1. Write a Goose migration in `apps/api/migrations`.
2. Add SQL in the sqlc query files and run `npm run sqlc` from the repository root.
3. Call the generated method from a small store or service, not from the handler if the rule is more than a single query.
4. Register the route in `NewRouter`. Put it in the authenticated group if it needs a user.
5. Add a router test beside `router_test.go`.

Apply migrations from `apps/api` with Goose, using the direct `DATABASE_URL`. Do not point Goose at the Neon pooler host.

## Logging

The process logs JSON to stdout through `slog`. It logs that Clerk verification is on or off. It does not log the database URL or the webhook secret.
