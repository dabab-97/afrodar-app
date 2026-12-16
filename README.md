# Afrodar App

Afrodar App is the main application repository for the Afrodar platform, being developed toward a real Android application and eventual Google Play release.

## Current repository and backend state

- The original exported application remains preserved as the root `index.html`; do not replace it until a separate build is verified.
- Structural/backend work is on `refactor/afrodar-app-structure`; `main` remains untouched.
- The active Supabase development project is `Afrodar Project` (`mmdtvoygjlrvofzcxoqz`, region `eu-north-1`).
- Ten PostgreSQL tables are live in `public`, with RLS enabled on all ten.
- Public marketplace views use `security_invoker=true` and expose only allowlisted store/product fields.
- Supabase issue checks currently return no warnings after public marketplace policy hardening.
- The initial Arab-country currency map is seeded for 21 countries. Palestine is intentionally not assigned a single default currency until its multi-currency treatment is designed.
- Frankfurter v2 FX service code exists, but production persistence/API routing is not yet connected.
- A Vite frontend workspace exists under `frontend/`, with a `package.json` defining dev/build/preview scripts.
- The current frontend application is still the minified Claude/Meta AI React export. Its data helper calls the relative `actions` endpoint; the app has not yet been migrated to Supabase Auth/Data API.
- No source map or original React component source has been found for the minified app bundle. Do not split it into guessed modules.
- No deployed preview, visual audit, or Android/Capacitor release build has been verified.
- No credentials, database passwords, service-role keys, or secret keys belong in this repository.

## Working rules

1. Preserve the original root `index.html` until a verified replacement is ready.
2. Continue structural work on `refactor/afrodar-app-structure`; do not modify `main` directly.
3. Never commit secrets or privileged Supabase credentials.
4. Keep RLS enabled and test anonymous and cross-user access before exposing data.
5. Do not invent backend endpoints or feature behavior.
6. Verify each extracted feature against the original before replacing the export.

## Planned work

1. Retain the original bundle as a behavioral/UI reference and establish maintainable React source separately.
2. Implement Supabase Auth and a secure first vertical slice (login, profile, health check).
3. Migrate profile, merchant settings, store, and product flows incrementally.
4. Implement remaining workflows only after their data model and permissions are approved.
5. Add automated tests and Android packaging after the standalone app is stable.

## Documentation

- [Frontend source-recovery audit](docs/FRONTEND-SOURCE-RECOVERY-AUDIT.md)
- [Backend build plan](docs/BACKEND-BUILD-PLAN.md)
- [Supabase setup and security baseline](docs/SUPABASE-SETUP.md)
- [Preliminary original actions contract](docs/ACTIONS-API-CONTRACT.md)
- [Entity model and RLS draft](docs/ENTITY-MODEL-AND-RLS-DRAFT.md)
- [Supabase database setup](docs/SUPABASE-DATABASE-SETUP.md)

## Frontend Supabase connection foundation

- `frontend/src/js/data/supabase-client.js` initializes the browser client from Vite environment variables only.
- `frontend/src/js/data/supabase-bootstrap.js` exposes the limited `window.AfrodarData` facade and performs a public-catalog connectivity probe when configured.
- The first data methods read public stores/products through the allowlisted views and read the signed-in user's own profile through existing RLS.
- Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in an ignored local `frontend/.env.local` file. Do not commit the publishable key, and never expose a secret/service-role key.
- The original Claude bundle still uses its legacy `actions` endpoint; the full screen-by-screen data migration is not complete.
- GitHub Actions now has a frontend build workflow on this branch. A successful build has not yet been observed for this integration commit.
