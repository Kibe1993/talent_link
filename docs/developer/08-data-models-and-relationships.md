# Data models and relationships

## PostgreSQL

### users

Created by the user service when a verified Clerk token or webhook arrives. Primary key `id` (uuid). Unique `clerk_user_id`. Optional `email`. `status` is `active`, `suspended`, or `deleted`. Consumed by `/v1/me` and role checks. Not the marketplace user id.

### user_roles

Foreign key `user_id` to `users.id`, cascade delete. Unique `(user_id, role)`. Role is `candidate`, `employer`, `staff`, or `admin`. The marketplace candidate/employer choice is not written here by the website. Dashboard admin works only after an operator inserts `admin`.

### clerk_webhook_events

Primary key is the Svix event id. Inserting the same id again is how the handler ignores a duplicate delivery. Stores `event_type` and `received_at`.

### counties

Primary key `id`. Unique `code` and `name`. Read by `GET /v1/counties`. The website search dropdown uses a copy of the names in `lib/marketplace/catalog.ts`, not this table.

```mermaid
erDiagram
  users ||--o{ user_roles : has
  users {
    uuid id PK
    text clerk_user_id UK
    text email
    text status
  }
  user_roles {
    uuid id PK
    uuid user_id FK
    text role
  }
  clerk_webhook_events {
    text id PK
    text event_type
  }
  counties {
    uuid id PK
    text code UK
    text name UK
  }
```

## Marketplace JSON

There is no ER enforcement. The diagram shows the ids the store actually matches.

```mermaid
erDiagram
  MUser ||--o| Profile : publishes
  MUser ||--o{ Subscription : holds
  MUser ||--o{ Payment : pays
  MUser ||--o{ Job : posts
  Payment ||--o| Subscription : activates
```

### User (`types.ts`)

`id`, `email`, `name`, `passwordHash`, `role` (`candidate` or `employer`), `createdAt`, optional `clerkId`. Clerk users get `passwordHash` `"clerk"`, which cannot pass `verifyPassword`. Email is unique in `register`. Created by `register` or `ensureClerk`.

### Profile

`id`, `userId`, public fields (name, headline, category, field, qualification, county, years, rateLabel, skills, photoFile) and private fields (bio, phone, email, resumeFile, resumeName). One profile per candidate in practice: `saveProfile` updates the row for that `userId` or inserts one. Validation is `validateProfile` in `store.ts`.

### Payment

`id`, `userId`, `plan`, `provider` (`paypal` or `mpesa`), `amount`, `currency` `KES`, optional `phone`, `status`, `providerRef`, `checkoutUrl`, `createdAt`, `paidAt`. Created by `startPayment`. Updated by `settle`.

### Subscription

`id`, `userId`, `plan`, `status` (`active`, `expired`, `cancelled`), `provider` (`paypal`, `mpesa`, or `seed`), `paymentId`, `startedAt`, `expiresAt`, `cancelledAt`. Created only by `activate` after a paid payment, or by the seed. See [13-subscription-and-payment-architecture.md](13-subscription-and-payment-architecture.md).

### Job, Testimony, ContactMessage

Jobs: `id`, `employerId`, `employerName`, title, category, field, county, qualification, description, `createdAt`. Testimonies: name, roleLine, quote, rating, `createdAt`. Messages: name, email, message, `createdAt`. No link from a job to a profile.

Proposed and not present: a separate candidates table, employers table, payment_transactions table, or subscription invoices. Do not document them as existing.
