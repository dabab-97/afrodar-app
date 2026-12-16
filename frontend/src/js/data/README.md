# Supabase browser data layer

This folder contains the first browser-side Supabase integration for the Afrodar frontend.

## Configuration

Create `frontend/.env.local` on the build/development machine using the values in `.env.example`:

```dotenv
VITE_SUPABASE_URL=https://mmdtvoygjlrvofzcxoqz.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your_sb_publishable_key
```

The root `.gitignore` excludes local environment files. Never put a Supabase secret/service-role key in browser code or Vite environment variables.

## Available data methods

Import `supabase` and `afrodarData` from `./supabase-client.js`.

- `listPublicStores({ limit, countryCode })`
- `listPublicProducts({ limit, countryCode, category })`
- `getCurrentProfile()`

The public catalog methods read only the allowlisted `public_store_directory` and `public_marketplace_products` views. Profile reads rely on the current Supabase Auth session and existing RLS.

## Browser bootstrap

`supabase-bootstrap.js` exposes the safe data facade as `window.AfrodarData` for the legacy export while it is being migrated. It also checks that the public store catalog can be read and publishes `window.AfrodarSupabaseStatus` plus an `afrodar:supabase-status` event.

## Important boundary

This is the connection foundation, not a completed migration of the Claude export. The legacy app still calls its old relative `actions` endpoint. Its existing screens and CRUD operations must be migrated to these methods incrementally; do not pretend that all app data now persists in Supabase.
