# Afrodar App — Backend Build Plan

Status: proposed implementation plan; stack and hosting provider are not yet approved.  
Decision recorded: 2026-12-15 — build and control our own backend.

## 1. Goal

Replace the Meta AI artifact-host `actions` dependency with an independently operated API and database, while preserving the current `index.html` export until the replacement frontend has been proven.

The backend must eventually support customer and merchant accounts, product listings, orders and invoices, persistent messaging, support, disputes, and secure media storage.

## 2. Recommended starting stack (proposal, not a decision)

- Runtime: Node.js LTS.
- API: Express or Fastify using JavaScript initially; TypeScript can be adopted once the project structure is stable.
- Database: PostgreSQL.
- Database access: Prisma ORM or a similarly maintained migration-based tool.
- Authentication: server-managed sessions or short-lived access tokens with refresh-token rotation; passwords hashed using Argon2id or bcrypt.
- Media: private object storage with signed upload/download URLs; never store large image/video blobs directly in ordinary relational rows.
- Realtime: add WebSocket/Socket.IO only when persistent chat is ready; voice/video calling will need a separate WebRTC signaling and TURN/STUN design.
- Hosting: choose after comparing cost, availability, data location, backup, and deployment options accessible to the project owner.

No provider, hosting plan, paid service, or final framework is selected by this document.

## 3. Proposed architecture

```text
Afrodar Android / Web client
          |
          | HTTPS + authenticated API
          v
Afrodar API (Node.js)
   |        |          |
   |        |          +---- Media object storage
   |        |
   |        +--------------- PostgreSQL
   |
   +------------------------ Realtime gateway (later)
```

The client must never connect directly to the database or contain server secrets.

## 4. Backend domains

1. Identity and access: registration, login, sessions, password reset, account status, roles.
2. Profiles: personal profile, business profile, privacy preferences, language.
3. Merchant onboarding: merchant type, subscription requests, verification workflow.
4. Marketplace: products, categories, stock, product media, merchant ownership.
5. Orders: cart/checkout decisions, order records, status history, cancellations and disputes.
6. Invoices and payments: invoice records and payment-provider integration only after requirements and provider are chosen.
7. Messaging: conversations, participants, messages, read state, attachments, blocking/reporting.
8. Support: support requests and moderation/admin workflow.
9. Notifications: user preferences and delivery records.
10. Realtime communications: later phase for WebRTC signaling; media traffic is not relayed through the ordinary REST API.

## 5. Security requirements

- Enforce authentication and ownership on the server for every private record.
- Validate request bodies, types, lengths, and allowed state transitions.
- Use parameterized database operations and database migrations.
- Hash passwords; never store raw passwords or tokens.
- Keep API keys, signing secrets, database credentials, and storage credentials out of Git and frontend bundles.
- Rate-limit login, password reset, messaging, and upload endpoints.
- Restrict upload size and file types; scan or validate uploaded media where feasible.
- Use HTTPS, secure headers, CORS allowlists, backups, and audit logs.
- Separate customer, merchant, support, and administrator permissions.
- Avoid collecting identity documents until retention, access, and verification requirements are defined.

## 6. Migration phases

### Phase 0 — Contract and preservation
- Preserve original `index.html` unchanged.
- Use the existing static audit and actions contract as a reference, not as a production database schema.
- Identify all UI actions, data fields, relationships, and error/loading states.
- Recover or test the current exported UI outside its original host where possible.

### Phase 1 — Project foundation
- Create backend package and environment configuration.
- Add health-check endpoint, configuration validation, structured logging, and error handling.
- Add database connection and migration workflow.
- Add automated API tests and a local development guide.

### Phase 2 — Identity and profiles
- Implement registration, login, logout, session renewal, and account ownership.
- Implement personal and business profiles and privacy settings.
- Add role/permission tests before exposing merchant data.

### Phase 3 — Marketplace
- Implement merchant onboarding and product CRUD.
- Implement secure image/video upload.
- Add product search, categories, stock validation, and pagination.

### Phase 4 — Orders and invoices
- Define checkout, order status transitions, cancellation, and dispute workflows.
- Define invoice numbering and immutable financial records.
- Integrate a payment provider only after a provider and compliance requirements are approved.

### Phase 5 — Messaging and notifications
- Persist conversations and messages.
- Add realtime delivery, read receipts, blocking, reporting, and notifications.
- Test reconnect, duplicate delivery, and offline behavior.

### Phase 6 — Calls and mobile release
- Design WebRTC signaling and TURN/STUN infrastructure.
- Test voice/video calls on real Android devices and constrained networks.
- Package the stabilized client as Android, then complete signed AAB, privacy disclosures, store assets, and release testing.

## 7. First implementation milestone

Before creating production tables or wiring frontend forms, produce:
- a complete UI-to-data inventory,
- a reviewed entity/relationship model,
- an API endpoint contract,
- an authentication and authorization model,
- local setup instructions and a repeatable test plan.

Only then implement the first backend vertical slice: health check, registration/login, and a protected profile endpoint.

## 8. Open decisions

- Final API framework and language typing.
- PostgreSQL hosting/provider and deployment region.
- Authentication/session strategy and any external identity provider.
- Object storage provider and media retention policy.
- Payment provider and supported countries/currencies.
- Admin/support operations and moderation roles.
- Privacy, identity verification, and data deletion policies.

These decisions must be confirmed before committing to paid infrastructure or collecting sensitive user data.
