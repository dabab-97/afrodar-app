begin;

alter table public.orders
  add column if not exists buyer_confirmed_at timestamptz;

create or replace function public.update_store_order_status(
  p_order_id uuid,
  p_status text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order public.orders%rowtype;
begin
  if auth.uid() is null then
    raise exception 'يجب تسجيل الدخول';
  end if;
  if p_status not in ('accepted','rejected','processing','shipped','cancelled') then
    raise exception 'حالة الطلب غير صالحة';
  end if;

  select o.* into v_order
  from public.orders o
  join public.business_profiles bp on bp.id = o.business_id
  where o.id = p_order_id
    and bp.user_id = auth.uid()
  for update of o;

  if not found then
    raise exception 'الطلب غير موجود أو لا تملك صلاحية إدارته';
  end if;

  if not (
    (v_order.status = 'pending' and p_status in ('accepted','rejected')) or
    (v_order.status = 'accepted' and p_status in ('processing','cancelled')) or
    (v_order.status = 'processing' and p_status in ('shipped','cancelled'))
  ) then
    raise exception 'لا يمكن نقل الطلب من الحالة الحالية إلى الحالة المطلوبة';
  end if;

  if p_status in ('rejected','cancelled') then
    update public.merchant_products p
       set quantity = p.quantity + i.quantity,
           updated_at = pg_catalog.now()
      from public.order_items i
     where i.order_id = v_order.id
       and p.id = i.product_id;
  end if;

  update public.orders
     set status = p_status,
         updated_at = pg_catalog.now()
   where id = v_order.id;

  return pg_catalog.jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'status', p_status
  );
end;
$function$;

revoke all on function public.update_store_order_status(uuid, text) from public, anon;
grant execute on function public.update_store_order_status(uuid, text) to authenticated;

create or replace function public.confirm_buyer_order_received(
  p_order_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order public.orders%rowtype;
begin
  if auth.uid() is null then
    raise exception 'يجب تسجيل الدخول أولاً.';
  end if;

  select o.* into v_order
    from public.orders o
   where o.id = p_order_id
     and o.buyer_user_id = auth.uid()
   for update;

  if not found then
    raise exception 'الطلب غير موجود أو لا تملك صلاحية تأكيد استلامه.';
  end if;

  if v_order.status <> 'shipped' then
    raise exception 'يمكنك تأكيد الاستلام بعد شحن الطلب فقط.';
  end if;

  update public.orders
     set status = 'delivered',
         buyer_confirmed_at = coalesce(buyer_confirmed_at, pg_catalog.now()),
         updated_at = pg_catalog.now()
   where id = v_order.id;

  return pg_catalog.jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'status', 'delivered',
    'buyer_confirmed_at', pg_catalog.now()
  );
end;
$function$;

revoke all on function public.confirm_buyer_order_received(uuid) from public, anon;
grant execute on function public.confirm_buyer_order_received(uuid) to authenticated;

commit;