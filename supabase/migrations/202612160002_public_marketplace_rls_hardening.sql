-- Afrodar public marketplace RLS hardening
-- Follow-up to 202612160001_initial_core_schema.
-- Public views use security_invoker=true; anonymous users receive only
-- column-level SELECT grants and RLS-filtered published catalogue rows.

begin;

-- Replace owner-wide policies with operation-specific policies so public
-- SELECT does not overlap with authenticated owner SELECT.
drop policy if exists business_profiles_owner_all on public.business_profiles;
drop policy if exists business_profiles_public_published_read on public.business_profiles;
drop policy if exists business_profiles_owner_select_or_public on public.business_profiles;

create policy business_profiles_owner_select_or_public
  on public.business_profiles for select to anon, authenticated
  using (
    publication_status = 'published'
    or (select auth.uid()) = user_id
  );
create policy business_profiles_owner_insert
  on public.business_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy business_profiles_owner_update
  on public.business_profiles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy business_profiles_owner_delete
  on public.business_profiles for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists merchant_products_owner_all on public.merchant_products;
drop policy if exists merchant_products_public_approved_read on public.merchant_products;
drop policy if exists merchant_products_owner_select_or_public on public.merchant_products;
drop policy if exists merchant_products_authenticated_owner_or_public_read on public.merchant_products;

create policy merchant_products_public_approved_read
  on public.merchant_products for select to anon
  using (
    publication_status = 'published'
    and moderation_status = 'approved'
  );
create policy merchant_products_authenticated_owner_or_public_read
  on public.merchant_products for select to authenticated
  using (
    (
      publication_status = 'published'
      and moderation_status = 'approved'
      and exists (
        select 1 from public.business_profiles b
        where b.id = merchant_products.business_id
          and b.publication_status = 'published'
      )
    )
    or exists (
      select 1 from public.business_profiles b
      where b.id = merchant_products.business_id
        and b.user_id = (select auth.uid())
    )
  );
create policy merchant_products_owner_insert
  on public.merchant_products for insert to authenticated
  with check (
    exists (
      select 1 from public.business_profiles b
      where b.id = merchant_products.business_id
        and b.user_id = (select auth.uid())
    )
  );
create policy merchant_products_owner_update
  on public.merchant_products for update to authenticated
  using (
    exists (
      select 1 from public.business_profiles b
      where b.id = merchant_products.business_id
        and b.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.business_profiles b
      where b.id = merchant_products.business_id
        and b.user_id = (select auth.uid())
    )
  );
create policy merchant_products_owner_delete
  on public.merchant_products for delete to authenticated
  using (
    exists (
      select 1 from public.business_profiles b
      where b.id = merchant_products.business_id
        and b.user_id = (select auth.uid())
    )
  );

-- Invoker views respect the caller's column grants and RLS.
drop view if exists public.public_marketplace_products;
drop view if exists public.public_store_directory;

grant select (id, store_name, description, country_code, city, merchant_level, created_at, publication_status)
  on public.business_profiles to anon, authenticated;
grant select (id, business_id, name, description, price, currency_code,
  product_condition, country_code, city, category, created_at,
  publication_status, moderation_status)
  on public.merchant_products to anon, authenticated;

create view public.public_store_directory
with (security_barrier = true, security_invoker = true) as
select b.id as store_id, b.store_name, b.description, b.country_code, b.city,
  b.merchant_level, b.created_at
from public.business_profiles b
where b.publication_status = 'published';

create view public.public_marketplace_products
with (security_barrier = true, security_invoker = true) as
select p.id as product_id, p.business_id as store_id, b.store_name, p.name,
  p.description, p.price, p.currency_code, p.product_condition,
  coalesce(p.country_code, b.country_code) as country_code,
  coalesce(p.city, b.city) as city, p.category, p.created_at
from public.merchant_products p
join public.business_profiles b on b.id = p.business_id
where p.publication_status = 'published'
  and p.moderation_status = 'approved'
  and b.publication_status = 'published';

revoke all on public.public_store_directory, public.public_marketplace_products from public;
grant select on public.public_store_directory, public.public_marketplace_products to anon, authenticated;

commit;
