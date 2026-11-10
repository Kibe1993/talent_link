# Project structure

```
apps/web                 Next.js marketplace
  app/                   App Router pages and route handlers
  components/            Header, footer, forms, talent card
  lib/marketplace/       Catalog, store, payments, access, uploads
  lib/api.ts             Fetch helper for the Go service
  messages/en.json       English UI copy
  data/                  gitignored store.json and uploads
  public/                Static files, including the client PDF
apps/api
  cmd/api/main.go        Process entry
  internal/config        Environment rules
  internal/httpapi       Chi router, middleware, handlers
  internal/auth          JWT verifier
  internal/users         User service and Postgres store
  internal/counties      County reader
  internal/db/sqlc       Generated query code
  migrations             Goose SQL
docs/developer           This manual
docs/ARCHITECTURE.md     Older Phase 0 note. Prefer this manual when they disagree.
.github/workflows/pipeline.yml
.env.example             Names only. No real secrets.
```

Pages under `apps/web/app`:

| Route | Role |
| --- | --- |
| `/` | Home |
| `/hire` | Search |
| `/talent/[id]` | One profile |
| `/get-hired` | Candidate editor |
| `/packages` | Plans and pay buttons |
| `/checkout/[id]` | Pending payment, including sandbox confirm |
| `/checkout/paypal/return` | PayPal capture |
| `/jobs`, `/jobs/new` | Vacancies |
| `/contact`, `/testimony` | Messages and reviews |
| `/account` | Signed-in summary, including package expiry |
| `/sign-in`, `/get-started`, `/sign-up` | Clerk windows when keys exist |
| `/counties`, `/dashboard` | Go API screens |
| `/media/photos/[id]` | Public photo bytes |
| `/media/resumes/[id]` | Private PDF |
| `/api/payments/mpesa` | Daraja callback |

`proxy.ts` runs Clerk middleware only when both Clerk keys are set, and only forces a session for `/dashboard`. Marketplace pages enforce their own rules inside the server components and actions.
