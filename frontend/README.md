# Afrodar frontend (isolated starter)

This is a new Vite + React application in `frontend/`. It deliberately does not replace or import the root Meta AI export at `/index.html`.

## Run locally

1. Install Node.js 20.19+ or 22.12+.
2. Copy `.env.example` to `.env`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` using the existing Afrodar Supabase project values. Never put a service-role or secret key in frontend variables.
4. From this directory run `npm install`, then `npm run dev`.

The app is designed mobile-first and includes Arabic/English switching, system/light/dark appearance selection, and Supabase email/phone OTP sign-in wiring.

## Current boundaries

- Email OTP can work after Supabase Auth email settings are configured.
- Phone OTP requires an SMS provider and templates configured in Supabase; it is not claimed to be live yet.
- The current milestone verifies authentication only. Profile creation/loading and account onboarding are the next implementation slice.
- The public catalogue and owner-scoped database policies remain enforced by Supabase; do not bypass them with client-side trust.
- No database migrations are run from this frontend setup. Reconcile hosted migration history before any Supabase CLI deployment.
