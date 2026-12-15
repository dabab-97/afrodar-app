# Afrodar App

Afrodar App is the main application repository for the Afrodar platform. This repository is being prepared for a structured, maintainable mobile-ready application and eventual publication on Google Play and the Apple App Store.

## Current repository state

- The existing Meta AI export is preserved as `index.html`.
- The export has not yet been decomposed into maintainable source modules.
- Supabase is the approved managed foundation for PostgreSQL, Auth, Storage, and later Realtime.
- Afrodar will own its application rules and API layer; it will not depend on Meta AI's `actions` host.
- No Supabase project or credentials have been provisioned or committed.
- Runtime dependencies, external assets, and the embedded action/API contract still need to be audited before migration.

## Working rules

1. Preserve the original `index.html` until a verified backup and replacement are ready.
2. Make structural work on `refactor/afrodar-app-structure`; do not modify `main` directly.
3. Do not commit secrets, database passwords, or privileged Supabase keys.
4. Enable and test Row Level Security (RLS) before exposing application tables.
5. Do not invent dependencies, backend endpoints, or feature behavior.
6. Verify each extracted feature against the original before replacing the export.

## Planned work

1. Audit the exported app, its runtime assumptions, assets, and API actions.
2. Complete the UI-to-data inventory and review the data model and access policies.
3. Provision separate Supabase development and production projects when ready.
4. Establish migrations, backend API structure, and automated security/regression tests.
5. Migrate features incrementally while keeping the original export intact.
6. Prepare mobile packaging and store-release workflow after the app runs reliably outside the export host.

## Backend documentation

- [Backend build plan](docs/BACKEND-BUILD-PLAN.md)
- [Supabase setup and security baseline](docs/SUPABASE-SETUP.md)
- [Preliminary original actions contract](docs/ACTIONS-API-CONTRACT.md)
