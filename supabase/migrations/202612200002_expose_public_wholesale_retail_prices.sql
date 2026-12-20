begin;
create or replace view public.public_marketplace_products
with (security_barrier = true, security_invoker = true) as
select
  p.id as product_id,
  p.business_id as store_id,
  b.store_name,
  p.name,
  p.description,
  p.price,
  p.currency_code,
  p.product_condition,
  coalesce(p.country_code, b.country_code) as country_code,
  coalesce(p.city, b.city) as city,
  p.category,
  p.created_at,
  p.image_urls,
  b.logo_path as store_logo_path,
  p.quantity,
  p.min_order,
  b.user_id as merchant_user_id,
  p.wholesale_price,
  p.retail_price
from public.merchant_products p
join public.business_profiles b on b.id = p.business_id
where p.publication_status = 'published'
  and p.moderation_status = 'approved'
  and b.publication_status = 'published';
grant select on public.public_marketplace_products to anon, authenticated;
commit;