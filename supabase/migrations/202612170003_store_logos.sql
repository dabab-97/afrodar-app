-- Store logo uploads from the merchant's device gallery.
-- Public reads are intentional for published store branding; writes remain owner-scoped.

begin;

alter table public.business_profiles
  add column if not exists logo_path text;

grant select (logo_path) on table public.business_profiles to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'store-logos',
  'store-logos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Merchants upload own store logos" on storage.objects;
create policy "Merchants upload own store logos"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'store-logos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1
    from public.business_profiles b
    where b.id::text = (storage.foldername(name))[2]
      and b.user_id = (select auth.uid())
  )
);

drop policy if exists "Merchants delete own store logos" on storage.objects;
create policy "Merchants delete own store logos"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'store-logos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1
    from public.business_profiles b
    where b.id::text = (storage.foldername(name))[2]
      and b.user_id = (select auth.uid())
  )
);

create or replace view public.public_store_directory
with (security_barrier = true, security_invoker = true) as
select b.id as store_id, b.store_name, b.description, b.country_code, b.city,
  b.merchant_level, b.created_at, b.logo_path
from public.business_profiles b
where b.publication_status = 'published';

create or replace view public.public_marketplace_products
with (security_barrier = true, security_invoker = true) as
select p.id as product_id, p.business_id as store_id, b.store_name, p.name,
  p.description, p.price, p.currency_code, p.product_condition,
  coalesce(p.country_code, b.country_code) as country_code,
  coalesce(p.city, b.city) as city, p.category, p.created_at, p.image_urls,
  b.logo_path as store_logo_path
from public.merchant_products p
join public.business_profiles b on b.id = p.business_id
where p.publication_status = 'published'
  and p.moderation_status = 'approved'
  and b.publication_status = 'published';

revoke all on public.public_store_directory, public.public_marketplace_products from public;
grant select on public.public_store_directory, public.public_marketplace_products to anon, authenticated;

commit;
