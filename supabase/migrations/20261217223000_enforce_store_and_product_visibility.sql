begin;

drop policy if exists business_profiles_public_published_read on public.business_profiles;
create policy business_profiles_public_published_read
on public.business_profiles
for select
to anon, authenticated
using (
  publication_status = 'published'
  and who_sees = 'everyone'
);

drop policy if exists merchant_products_authenticated_owner_or_public_read on public.merchant_products;
drop policy if exists merchant_products_public_approved_read on public.merchant_products;
drop policy if exists merchant_products_owner_select on public.merchant_products;

create policy merchant_products_owner_select
on public.merchant_products
for select
to authenticated
using (
  exists (
    select 1
    from public.business_profiles b
    where b.id = merchant_products.business_id
      and b.user_id = (select auth.uid())
  )
);

create policy merchant_products_public_approved_read
on public.merchant_products
for select
to anon, authenticated
using (
  publication_status = 'published'
  and moderation_status = 'approved'
  and exists (
    select 1
    from public.business_profiles b
    where b.id = merchant_products.business_id
      and b.publication_status = 'published'
      and b.who_can_see_products = 'everyone'
  )
);

commit;