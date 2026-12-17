-- Restrict anonymous catalogue access to the explicit public views.
-- The views are trusted, owner-executed allowlists with security barriers;
-- their predicates expose only published stores and approved, published products.

begin;

alter view public.public_store_directory
  set (security_invoker = false, security_barrier = true);
alter view public.public_marketplace_products
  set (security_invoker = false, security_barrier = true);

revoke select (id, store_name, description, country_code, city, merchant_level, created_at, publication_status)
  on table public.business_profiles from anon;
revoke select (id, business_id, name, description, price, currency_code,
  product_condition, country_code, city, category, created_at,
  publication_status, moderation_status)
  on table public.merchant_products from anon;

drop policy if exists merchant_products_public_approved_read
  on public.merchant_products;

drop policy if exists business_profiles_owner_select_or_public
  on public.business_profiles;
create policy business_profiles_owner_select
  on public.business_profiles for select to authenticated
  using ((select auth.uid()) = user_id);

commit;
