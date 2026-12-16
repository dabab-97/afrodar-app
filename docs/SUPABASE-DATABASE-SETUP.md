# Supabase database — initial migration

This repository now contains the first proposed core database migration:

`supabase/migrations/202612160001_initial_core_schema.sql`

Target platform: the approved Supabase project. Apply this migration only to the intended development project after reviewing it in the Supabase SQL Editor. **Committing this file to GitHub does not execute it and does not create live tables.**

## Included tables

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

## Security model

- RLS is enabled on all ten tables.
- Direct table access is owner-scoped; anonymous users receive no direct table access to profiles, stores, or products.
- Anonymous/public marketplace browsing is through two explicit allowlist views: `public_store_directory` and `public_marketplace_products`. These omit phone numbers, user IDs, settings, inventory quantity, and wholesale/retail prices.
- Product moderation status cannot be set by a merchant through client grants.
- Merchant level cannot be changed through ordinary client grants; the upgrade/downgrade workflow and capability matrix still need an explicit decision.
- Support ticket status and staff assignment are not writable by the requester.
- FX cache has no anon/authenticated grants; backend/service role only.
- Frankfurter rates are for display only, not checkout or settlement. SDG conversion remains disabled in the FX service pending suitability review.

## Not included yet

Orders, checkout, payments, invoices, messaging, friendships/follows, feed/reels, notifications, calls, identity/selfie verification, OTP provider configuration, and support staff role/assignment policies are intentionally not fabricated in this first migration. The existing registration-profile workflow also remains unresolved and is not created as a separate table.

## Before live execution

1. Confirm this is the correct Supabase development project.
2. Review and apply the SQL migration in Supabase SQL Editor (or through a configured migration runner).
3. Verify tables, grants, RLS flags, and public-view column allowlists in the database.
4. Run anonymous and cross-user negative security tests.
5. Configure Supabase Auth and then implement the signup/login → profile → one-store vertical slice.

Never put the service-role key, database password, or other secret in the client, repository, or chat. No live database change is claimed until the migration is applied and verified in Supabase.
