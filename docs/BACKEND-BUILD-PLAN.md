# Afrodar App — Backend Build Plan

Status: Supabase is the approved platform decision (2026-12-15). Hosting region, paid plan, and the custom API framework remain unselected.

## 1. Goal

Replace the Meta AI artifact-host `actions` dependency with an independently controlled Afrodar backend, while preserving the current `index.html` export until the replacement frontend has been proven.

## 2. Approved platform decision

**Use Supabase as the managed PostgreSQL and backend-services foundation.**

Approved Supabase responsibilities:
- PostgreSQL database as the source of truth.
- Supabase Auth for user identity and session/token lifecycle.
- Supabase Storage for user/product media, using private buckets and controlled access.
- Supabase Realtime where live updates are appropriate, especially later messaging and presence features.
- Row Level Security (RLS) policies to enforce data access at the database boundary.

Afrodar will still own its product rules, data model, permissions, API behavior, workflows, moderation, and integration logic. We will not depend on Meta AI's `actions` host or another person's backend.

**Not yet selected:** Supabase organization/project/region, paid plan, custom API framework/runtime, payment provider, and production domain. No project has been provisioned and no credentials have been added to the repository.

## 3. Target architecture

```text
Afrodar Android / Web client
       |                  |
       | Auth SDK         | HTTPS requests
       v                  v
Supabase Auth       Afrodar API layer
       |                  |
       | JWT               | validated user context
       +------------------+
                          |
                          v
                  Supabase PostgreSQL
                    |           |
                    | RLS       | migrations
                    v           v
                User data   Versioned schema
                          |
                 Supabase Storage
                 private media buckets

Supabase Realtime: introduced when persistent chat/presence is implemented.
```

The app must never contain a database password, Supabase secret/service-role key, signing secret, or other server credential. The publishable/anon client key is not a secret, but it is safe only when every exposed table and storage bucket is protected by correctly tested RLS policies.

## 4. Security rules

- Enable RLS on every table exposed through the Supabase Data API.
- Default-deny private data; add explicit policies for each operation and role.
- Derive user identity from verified Supabase JWTs on the server; never trust a client-supplied user ID.
- Keep privileged Supabase keys and database connection strings server-side only.
- Use private storage buckets and short-lived signed URLs where appropriate.
- Validate input and state transitions in Afrodar-owned server logic.
- Add rate limits, audit trails, backups, and operational monitoring before production.
- Test cross-user and cross-merchant access explicitly; a successful UI flow is not a security test.
- Never collect identity documents/selfies until purpose, access, retention, and deletion rules are approved.

## 5. Existing client contract to migrate

The source audit found client calls to `records.list`, `records.create`, `records.replace`, and `records.delete` against a relative `actions` endpoint. Observed collections include profiles, merchant settings/types, products, disputes, blocked contacts, subscription requests, and support requests.

These are discovery clues, **not an approved schema**. Before creating production tables, map every screen to its fields, ownership, relationships, validation rules, and access policies. The current source did not establish persistent chat, invoice, or order data contracts.

## 6. Migration phases

### Phase 0 — Preserve and specify
- Keep the original `index.html` unchanged.
- Complete the UI-to-data inventory and confirm field meanings and ownership.
- Design an entity/relationship model and RLS matrix.
- Define the API contract, error model, idempotency, and migration strategy.

### Phase 1 — Supabase foundation
- Create the Supabase organization/project only when the owner is ready to provision it.
- Choose a region based on user latency, availability, and legal/data considerations.
- Add Supabase CLI configuration and versioned SQL migrations.
- Create development and production environments separately.
- Establish environment-variable handling without committing secrets.
- Add a health check and repeatable local/test setup for the Afrodar API layer.

### Phase 2 — Identity and profiles
- Configure Auth providers, email/phone verification, password reset, and session lifecycle.
- Create the profile model linked to Auth users.
- Add and test RLS policies for personal and business profile ownership.
- Implement registration, login, logout, and protected profile flows.

### Phase 3 — Marketplace and media
- Merchant onboarding, product CRUD, categories, stock, search, and pagination.
- Private media buckets, upload limits, content-type checks, and ownership policies.

### Phase 4 — Orders, invoices, and disputes
- Approve order lifecycle, invoice numbering, immutable financial records, and dispute states.
- Integrate payments only after country/currency/provider requirements are decided.

### Phase 5 — Messaging and notifications
- Persist conversations/messages and participant permissions.
- Add Realtime delivery, read state, blocking/reporting, and notification preferences.

### Phase 6 — Calls and mobile release
- Design WebRTC signaling and TURN/STUN separately from ordinary database traffic.
- Test on real Android devices and constrained networks.
- Package the stable client, test release builds, and prepare signed AAB/store requirements.

## 7. First implementation milestone

1. Finish the UI-to-data inventory.
2. Review entity relationships and ownership.
3. Approve the RLS access matrix.
4. Provision a development Supabase project.
5. Add the first migration only after the model and policies are reviewed.
6. Implement and test the first vertical slice: registration/login, protected profile read/update, and health check.

## 8. Open decisions

- Supabase project region and organization.
- Whether to begin on Free for development and when to move to Pro for production.
- Custom API framework/runtime (Node.js is still the working direction; Fastify/Express not selected).
- SMS/email delivery provider and verification flow.
- Object-storage retention and media-processing requirements.
- Payment provider, supported countries, and currencies.
- Admin/support roles, moderation, privacy, identity verification, and data deletion.

## 9. Official references

- Supabase database: https://supabase.com/docs/guides/database/overview
- Supabase data security and RLS: https://supabase.com/docs/guides/database/secure-data
- Supabase Auth architecture: https://supabase.com/docs/guides/auth/architecture
- Supabase pricing: https://supabase.com/pricing
