# Afrodar App — Supabase Foundation

Decision date: 2026-12-15  
Status: approved platform; no Supabase project or credentials provisioned yet.

## What we are adopting

Supabase is the approved managed foundation for Afrodar:
- PostgreSQL database.
- Supabase Auth.
- Supabase Storage.
- Supabase Realtime when the relevant features are implemented.
- PostgreSQL Row Level Security (RLS) for data access control.

Afrodar retains ownership of its application rules, schema, API contract, roles, moderation, and business workflows.

## Project setup sequence

1. Create an Afrodar-owned Supabase organization and development project.
2. Select a region after checking likely user latency, availability, and applicable data requirements.
3. Keep production separate from development; do not use a development database as the live production database.
4. Store project URL and publishable key in local environment configuration.
5. Keep secret/service-role keys and database passwords only in trusted server-side secret storage.
6. Initialize Supabase CLI and commit only non-secret configuration and versioned migrations.
7. Enable RLS on every app table exposed through the Data API before adding real user data.
8. Create private Storage buckets; define upload/read/delete policies before enabling uploads.
9. Test that one user cannot read, edit, or delete another user's records or media.
10. Add backups, monitoring, and production billing controls before public launch.

## Environment variables

Use a local ignored `.env` file. Never commit actual values.

Client-safe configuration:
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`

Server-only configuration:
- `SUPABASE_SECRET_KEY` (or the server-only privileged key supplied for the project)
- Database connection credentials, if the custom API uses a direct PostgreSQL connection.

Do not expose server-only values through frontend build variables, mobile bundles, logs, screenshots, or GitHub.

## Security baseline

- RLS enabled on every exposed table.
- Explicit SELECT/INSERT/UPDATE/DELETE policies; no permissive catch-all policy.
- Ownership checks based on authenticated user identity, not request-body user IDs.
- Private media buckets and signed URLs where suitable.
- Validation and authorization on the server for sensitive workflows.
- Automated tests for unauthenticated access and cross-user/cross-merchant access.

## What is intentionally not created yet

The current HTML export reveals collection names and some fields, but not the complete authoritative data model. Therefore this setup note does not create tables, buckets, policies, auth providers, or sample production data. Those must follow the reviewed entity model and RLS matrix.

## Current project state

- Supabase platform choice: approved.
- Supabase organization/project: not yet created.
- Region and billing plan: not selected.
- API framework: not selected.
- Credentials: none stored in this repository.
- Original `index.html`: must remain unchanged.
