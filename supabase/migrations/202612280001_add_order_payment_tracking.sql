-- Track payment collection separately from order fulfilment.
alter table public.orders
  add column if not exists payment_status text not null default 'pending',
  add column if not exists payment_received_at timestamptz;

alter table public.orders
  drop constraint if exists orders_payment_status_check;
alter table public.orders
  add constraint orders_payment_status_check
  check (payment_status in ('pending', 'paid', 'refunded'));

create index if not exists orders_business_created_at_idx
  on public.orders (business_id, created_at desc);

drop policy if exists "merchants can update payment status on own orders" on public.orders;
create policy "merchants can update payment status on own orders"
on public.orders
for update
to authenticated
using (
  exists (
    select 1 from public.business_profiles bp
    where bp.id = orders.business_id
      and bp.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1 from public.business_profiles bp
    where bp.id = orders.business_id
      and bp.user_id = (select auth.uid())
  )
);

grant update (payment_status, payment_received_at) on table public.orders to authenticated;

create or replace function public.set_store_order_payment_status(
  p_order_id uuid,
  p_payment_status text
)
returns public.orders
language plpgsql
security invoker
set search_path = ''
as $$
declare
  updated_order public.orders;
begin
  if auth.uid() is null then
    raise exception 'يجب تسجيل الدخول أولاً.';
  end if;
  if p_payment_status not in ('pending', 'paid') then
    raise exception 'حالة الدفع غير صالحة.';
  end if;
  update public.orders o
     set payment_status = p_payment_status,
         payment_received_at = case
           when p_payment_status = 'paid' then coalesce(o.payment_received_at, now())
           else null
         end
   where o.id = p_order_id
     and exists (
       select 1 from public.business_profiles bp
       where bp.id = o.business_id and bp.user_id = auth.uid()
     )
  returning o.* into updated_order;
  if not found then
    raise exception 'الطلب غير موجود أو لا تملك صلاحية تعديله.';
  end if;
  return updated_order;
end;
$$;

revoke all on function public.set_store_order_payment_status(uuid, text) from public, anon;
grant execute on function public.set_store_order_payment_status(uuid, text) to authenticated;
