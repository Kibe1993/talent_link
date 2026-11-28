# Database Architecture

## Current stores

- The Go API uses PostgreSQL/Neon for `users`, `user_roles`, Clerk webhook receipts, and county reference data. Schema changes are Goose migrations in `apps/api/migrations`; `apps/api/sqlc/schema.sql` is the sqlc snapshot.
- The marketplace currently uses `apps/web/data/store.json` and an adjacent uploads directory through `apps/web/lib/marketplace/store.ts`. It contains marketplace users, memberships, candidate profiles, employer profiles, payments, subscriptions, saved candidates, jobs, contact messages, and testimonials. Jobs include work type, skills, experience, and deadline; profiles include visibility and availability.
- The web JSON store and PostgreSQL identity records are separate and are not synchronized. Clerk identity sync in Go does not write marketplace profiles or roles.
- A newly initialized production JSON store starts empty. Development may initialize demo records from `apps/web/lib/marketplace/seed.ts`.

## Migration constraint

Do not replace or delete a JSON store as part of database work. First inventory live records, preserve source IDs, identify file references, make a restorable backup, define an idempotent import, and reconcile Clerk IDs and marketplace account memberships. The current application has no such import tool or PostgreSQL marketplace schema.
