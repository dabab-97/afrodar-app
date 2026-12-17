-- Restore RLS-aware public views and anonymous column grants after
-- removing direct broad access. Anonymous product rows must also belong
-- to a published store.

begin;

alter view public.public_store_directory
  set (security_invoker = true, security_barrier = true);
alter view public.public_marketplace_products
  set (security_invoker = true, security_barrier = true);

grant select (id, store_name, description, country_code, city, merchant_level, created_at, publication_status)
  on table public.business_profiles to anon;
grant select (id, business_id, name, description, price, currency_code,
  product_condition, country_code, city, category, created_at,
  publication_status, moderation_status, image_urls)
  on table public.merchant_products to anon;

create policy business_profiles_public_published_read
  on public.business_profiles for select to anon, authenticated
  using (publication_status = 'published');

create policy merchant_products_public_approved_read
  on public.merchant_products for select to anon
  using (
    publication_status = 'published'
    and moderation_status = 'approved'
    and exists (
      select 1
      from public.business_profiles b
      where b.id = merchant_products.business_id
        and b.publication_status = 'published'
    )
  );

commit;
