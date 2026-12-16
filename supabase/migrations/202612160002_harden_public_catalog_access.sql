begin;

-- Public catalog must not grant authenticated users broad SELECT access to private
-- store/product columns. Keep base-table RLS owner-only and expose only these
-- fixed, published fields through narrowly-scoped SECURITY DEFINER RPC functions.
drop policy if exists business_profiles_public_published_read on public.business_profiles;
drop policy if exists merchant_products_public_approved_read on public.merchant_products;

drop view if exists public.public_marketplace_products;
drop view if exists public.public_store_directory;

create or replace function public.get_public_store_directory()
returns table (
  store_id uuid,
  store_name text,
  description text,
  country_code character(2),
  city text,
  merchant_level text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.store_name, b.description, b.country_code, b.city,
         b.merchant_level, b.created_at
  from public.business_profiles as b
  where b.publication_status = 'published'
  order by b.created_at desc;
$$;

create or replace function public.get_public_marketplace_products()
returns table (
  product_id uuid,
  store_id uuid,
  store_name text,
  name text,
  description text,
  price numeric,
  currency_code character(3),
  product_condition text,
  country_code character(2),
  city text,
  category text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.business_id, b.store_name, p.name, p.description, p.price,
         p.currency_code, p.product_condition,
         coalesce(p.country_code, b.country_code),
         coalesce(p.city, b.city), p.category, p.created_at
  from public.merchant_products as p
  join public.business_profiles as b on b.id = p.business_id
  where p.publication_status = 'published'
    and p.moderation_status = 'approved'
    and b.publication_status = 'published'
  order by p.created_at desc;
$$;

revoke all on function public.get_public_store_directory() from public;
revoke all on function public.get_public_store_directory() from anon, authenticated;
grant execute on function public.get_public_store_directory() to anon, authenticated;

revoke all on function public.get_public_marketplace_products() from public;
revoke all on function public.get_public_marketplace_products() from anon, authenticated;
grant execute on function public.get_public_marketplace_products() to anon, authenticated;

commit;