# Database architecture

## PostgreSQL, owned by the Go API

Migrations:

- `00001_identity.sql` creates `users`, `user_roles`, and `clerk_webhook_events`.
- `00002_counties.sql` creates `counties` and inserts the 47 constitutional counties.

```sql
CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    clerk_user_id text NOT NULL UNIQUE,
    email text,
    status text NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'suspended', 'deleted')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE user_roles (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role text NOT NULL CHECK (role IN ('candidate', 'employer', 'staff', 'admin')),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, role)
);

CREATE TABLE clerk_webhook_events (
    id text PRIMARY KEY,
    event_type text NOT NULL,
    received_at timestamptz NOT NULL DEFAULT now()
);
```

`user_roles_user_id_idx` indexes `user_roles.user_id`. `counties.code` and `counties.name` are unique. County codes are three digits.

sqlc reads these tables. Handlers do not concatenate SQL. That is the injection boundary for the API.

The comment in the identity migration is a rule: nothing in the HTTP API inserts `staff` or `admin`. Those rows are written with SQL by an operator.

## JSON store, owned by the website

`apps/web/data/store.json` is one document:

- `users` marketplace accounts, including a `clerkId` when the person came from Clerk
- `profiles`
- `subscriptions`
- `payments`
- `testimonies`
- `messages`
- `jobs`

There are no foreign keys. Relationships are string ids checked in `store.ts`. Two requests are serialized with an in-process lock. Two Node processes writing the same file can still corrupt it. That is a limit of this store.

`normalize` repairs older files: it adds `payments` if missing, and it fills subscription `id`, `expiresAt`, and `cancelledAt` when those fields were absent.

## What is not in either database

PayPal and M-Pesa keep their own payment records. This app stores the provider reference (`providerRef`) and the local status. There is no transactions table beyond the `payments` array.

## Moving the marketplace to PostgreSQL later

Add Goose migrations for profiles, subscriptions, payments, jobs, testimonies, and messages. Generate sqlc. Move `openMarketplace` method by method onto a Postgres store with the same return types so `canRevealPrivate` and the actions do not change. Keep the JSON file as a one-time import. Do not dual-write for long. Uploads can stay on disk or move to object storage in the same change. Until that migration, do not expect the Go user id and the marketplace user id to be the same value.
