# Development workflow

Run commands from the directory named here. PowerShell does not accept `&&`. Use one command per step, or `if ($LASTEXITCODE -ne 0)`.

## Install

Repository root:

```powershell
npm install
npm install --prefix apps/web
```

`apps/api` has no npm install. `go` downloads modules on the first `go test` or `go run`.

## Website

```powershell
npm run dev:web
```

Open http://localhost:3000. This reads `apps/web/.env.local`. It does not read the root `.env` by itself. Copy the website keys into `apps/web/.env.local`. Restart the dev server after changing that file.

The desktop copy at `C:\Users\kiber\Desktop\hr_assistant_new` is a second tree. It does not update when this repository changes until files are copied. Its website is started from `hr_assistant_new\apps\web` with `npm run dev`. Use `-p 3001` when 3000 is taken.

## API

```powershell
cd apps\api
go run ./cmd/api
```

Health: http://localhost:8080/health. Database: http://localhost:8080/ready.

godotenv reads `apps\api\.env` only because that is the working directory. A root `.env` is not loaded by this command. Keep the API variables in `apps/api/.env`. The root `.env.example` is the checklist, not the file the process opens.

## Migrations

From `apps/api`, set `DATABASE_URL` from that `.env` without printing it, then:

```powershell
go run github.com/pressly/goose/v3/cmd/goose@v3.26.0 -dir migrations postgres "$env:DATABASE_URL" up
```

Quote the variable. Neon URLs contain `?`.

## sqlc

From the repository root: `npm run sqlc`. Commit the generated files under `internal/db/sqlc`.

## Tests

Root: `npm run pipeline`. Website only: `npm run test:web`. API only: `npm run test:api`.

## Debugging

- Profile or payment bugs: one Node process, then read `apps/web/data/store.json`. Do not commit it.
- County or dashboard bugs: `/ready` first, then the Clerk token on `/v1/me`.
- Payment bugs: confirm `providerMode` by whether the checkout page shows the sandbox button. A sandbox button means the provider was not called.
