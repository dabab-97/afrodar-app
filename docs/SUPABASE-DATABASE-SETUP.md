# Supabase database — live development baseline

Project: `Afrodar Project`  
Project ref: `mmdtvoygjlrvofzcxoqz`  
Region: `eu-north-1`  
Last verified: 2026-12-16

## Applied schema and data changes

The live development database now has the ten-table core schema, hardened public catalogue access, and 21 initial Arab League country/currency mappings. The GitHub replay bundle is:

1. `supabase/migrations/202612160001_initial_core_schema.sql` — initial ten-table core schema and RLS baseline.
2. `supabase/migrations/202612160002_public_marketplace_rls_hardening.sql` — consolidated owner/public policies and invoker-security catalogue views.
3. `supabase/migrations/202612160003_seed_initial_arab_country_currency_map.sql` — initial 21 country/currency mappings.

These SQL changes were applied to the live development project through Supabase MCP and verified against the live database. The hosted migration history currently contains six MCP-generated migration entries (the initial schema, four incremental RLS/view fixes, and the currency seed). Those hosted version identifiers do not yet map one-to-one to the three consolidated GitHub replay files. **Do not run `supabase db push` or another CLI migration deployment until the hosted migration history and repository filenames are reconciled.** The current GitHub files describe the intended clean replay state; the live database remains verified independently.

## Live tables

- `profiles` — Auth-linked profile, country, Arabic/English preference, system/light/dark theme.
- `personal_profiles` — optional private personal details.
- `business_profiles` — exactly one store per Auth user; small/large level on the same store record.
- `merchant_settings` — merchant notification and display preferences.
- `merchant_products` — original listing price and ISO currency, inventory, publication and moderation states.
- `blocked_users` — stable user-to-user block relationship.
- `subscription_requests` — authenticated requests; approval/payment is not inferred.
- `support_requests` — authenticated tickets, requester-scoped.
- `country_currency_map` — configurable country-to-currency reference.
- `fx_rates` — backend-only indicative display-rate cache.

All ten tables have RLS enabled. Current row counts are zero except `country_currency_map`, which has 21 seeded mappings.

## Public browsing and security verification

- `public_store_directory` and `public_marketplace_products` are invoker-security views (`security_invoker=true`) and expose allowlisted public fields only.
- Anonymous catalogue queries execute successfully.
- Anonymous users do not have permission to read `business_profiles.contact_phone`, support tickets, or the FX cache.
- Public view columns omit owner IDs, phone numbers, inventory quantities, wholesale/retail prices, and staff assignment fields.
- Product moderation status cannot be set by a merchant through client grants.
- Merchant level cannot be changed through ordinary client grants; the upgrade/downgrade workflow and capability matrix still need an explicit decision.
- Support ticket status and staff assignment are not writable by the requester.
- Supabase issue checks returned no current warnings after policy consolidation.

The anonymous catalogue query returned zero rows because no stores or products have been seeded yet. Authenticated cross-user tests with real test accounts and negative insert/update tests remain pending.

## Country/currency seed

Twenty-one Arab League country mappings are seeded. Palestine is intentionally omitted from the one-country/one-currency map because ILS, JOD, and USD are all used in practice; a multi-currency country model or explicit product decision is needed before setting a default. Sudan maps to SDG for display context, but SDG FX conversion remains blocked until the USD/SDG quote and market suitability are verified.

## Not included yet

Orders, checkout, payments, invoices, messaging, friendships/follows, feed/reels, notifications, calls, identity/selfie verification, OTP provider configuration, and support staff role/assignment policies are not implemented. Do not treat visible UI controls as proof that these services exist.

## Frontend integration boundary

The original root `index.html` is unchanged. The frontend remains a bundled Meta AI export whose data helper calls the relative `actions` endpoint. It has not yet been migrated to Supabase Auth or the Data API. The repository currently has no `package.json`, Vite build, or maintainable React source entry point. The next step is to establish a separate app source/build and implement an Auth-first vertical slice without replacing the original export.

Never put the service-role key, database password, or other secret in the client, repository, or chat.
