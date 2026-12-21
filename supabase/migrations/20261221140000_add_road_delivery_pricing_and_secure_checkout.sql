begin;

create table if not exists public.platform_delivery_rates (
  currency_code char(3) primary key check (currency_code ~ '^[A-Z]{3}$'),
  price_per_km numeric(14,2) not null check (price_per_km >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.platform_delivery_rates enable row level security;
revoke all on public.platform_delivery_rates from public, anon, authenticated;
grant select, insert, update, delete on public.platform_delivery_rates to service_role;

alter table public.orders add column if not exists delivery_fee numeric(14,2) not null default 0;
alter table public.orders drop constraint if exists orders_delivery_fee_check;
alter table public.orders add constraint orders_delivery_fee_check check (delivery_fee >= 0);

-- The browser must no longer be able to create orders with a client-computed distance or fee.
revoke all on function public.place_store_order(uuid,jsonb,text,text,text,text,text,text,float8,float8,float8) from public, anon, authenticated;

drop function if exists public.place_store_order_routed(uuid,uuid,jsonb,text,text,text,text,text,float8,float8,float8,numeric,numeric);
create function public.place_store_order_routed(
 p_buyer_user_id uuid,
 p_business_id uuid,
 p_items jsonb,
 p_customer_name text,
 p_customer_phone text,
 p_country_code text,
 p_city text,
 p_delivery_address text,
 p_delivery_notes text,
 p_delivery_latitude double precision,
 p_delivery_longitude double precision,
 p_delivery_location_accuracy_meters double precision,
 p_delivery_distance_km numeric,
 p_delivery_fee numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
 v_order_id uuid;
 v_order_number text;
 v_currency char(3);
 v_subtotal numeric(14,2):=0;
 v_item jsonb;
 v_product public.merchant_products%rowtype;
 v_qty integer;
 v_store_latitude double precision;
 v_store_longitude double precision;
 v_total numeric(14,2);
begin
 if p_buyer_user_id is null then raise exception 'حساب المشتري غير صالح'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'السلة فارغة'; end if;
 if char_length(btrim(coalesce(p_customer_name,'')))<2
 or char_length(btrim(coalesce(p_customer_phone,'')))<5
 or char_length(btrim(coalesce(p_city,'')))<1
 or char_length(btrim(coalesce(p_delivery_address,'')))<3
 or p_country_code !~ '^[A-Z]{2}$' then raise exception 'أكمل بيانات التوصيل بصورة صحيحة'; end if;
 if (p_delivery_latitude is null)<>(p_delivery_longitude is null) then raise exception 'إحداثيات الموقع غير مكتملة'; end if;
 if p_delivery_latitude is not null and (p_delivery_latitude not between -90 and 90
 or p_delivery_longitude not between -180 and 180
 or (p_delivery_location_accuracy_meters is not null and p_delivery_location_accuracy_meters<0))
 then raise exception 'إحداثيات الموقع غير صحيحة'; end if;
 if p_delivery_latitude is null then
   if p_delivery_distance_km is not null or coalesce(p_delivery_fee,0)<>0 then
     raise exception 'رسوم التوصيل تتطلب موقع المشتري';
   end if;
 else
   if p_delivery_distance_km is null or p_delivery_distance_km<=0
     or p_delivery_distance_km>5000 or p_delivery_fee is null or p_delivery_fee<0 then
     raise exception 'بيانات مسافة أو رسوم التوصيل غير صحيحة';
   end if;
 end if;
 select store_latitude,store_longitude into v_store_latitude,v_store_longitude
 from public.business_profiles
 where id=p_business_id and publication_status='published';
 if not found then raise exception 'المتجر غير متاح للطلب حالياً'; end if;
 if v_store_latitude is null or v_store_longitude is null then
   raise exception 'التاجر لم يحدد موقع متجره الجغرافي بعد. اطلب منه تحديث الموقع.';
 end if;
 select currency_code into v_currency
 from public.merchant_products
 where business_id=p_business_id and publication_status='published'
 and moderation_status='approved' order by created_at limit 1;
 if v_currency is null then raise exception 'لا توجد منتجات متاحة في المتجر'; end if;
 if p_delivery_latitude is not null and not exists (
   select 1 from public.platform_delivery_rates r
   where r.currency_code=v_currency and r.price_per_km>=0
 ) then raise exception 'لم يحدد الأدمن سعر التوصيل لهذه العملة'; end if;
 v_order_number:='AFD-'||to_char(now(),'YYYYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
 insert into public.orders(
  order_number,buyer_user_id,business_id,customer_name,customer_phone,country_code,city,
  delivery_address,delivery_notes,payment_method,currency_code,subtotal,
  delivery_latitude,delivery_longitude,delivery_location_accuracy_meters,
  delivery_distance_km,delivery_fee
 ) values (
  v_order_number,p_buyer_user_id,p_business_id,btrim(p_customer_name),btrim(p_customer_phone),
  p_country_code,btrim(p_city),btrim(p_delivery_address),coalesce(p_delivery_notes,''),
  'cash_on_delivery',v_currency,0,p_delivery_latitude,p_delivery_longitude,
  p_delivery_location_accuracy_meters,p_delivery_distance_km,coalesce(p_delivery_fee,0)
 ) returning id into v_order_id;
 for v_item in select value from jsonb_array_elements(p_items) loop
  if (v_item->>'product_id') is null or (v_item->>'quantity') !~ '^[0-9]+$' then
    raise exception 'بيانات منتج غير صحيحة';
  end if;
  v_qty:=(v_item->>'quantity')::integer;
  select * into v_product from public.merchant_products
  where id=(v_item->>'product_id')::uuid and business_id=p_business_id
   and publication_status='published' and moderation_status='approved'
  for update;
  if not found then raise exception 'أحد المنتجات لم يعد متاحاً'; end if;
  if v_qty<v_product.min_order then raise exception 'الكمية أقل من الحد الأدنى للطلب: %',v_product.name; end if;
  if v_qty>v_product.quantity then raise exception 'الكمية المطلوبة غير متوفرة: %',v_product.name; end if;
  if v_product.currency_code<>v_currency then raise exception 'عملة المنتجات داخل الطلب غير متطابقة'; end if;
  insert into public.order_items(order_id,product_id,product_name,unit_price,quantity,line_total)
  values(v_order_id,v_product.id,v_product.name,v_product.price,v_qty,v_product.price*v_qty);
  v_subtotal:=v_subtotal+v_product.price*v_qty;
  update public.merchant_products set quantity=quantity-v_qty,updated_at=now() where id=v_product.id;
 end loop;
 v_total:=v_subtotal+coalesce(p_delivery_fee,0);
 update public.orders set subtotal=v_subtotal where id=v_order_id;
 return jsonb_build_object(
  'order_id',v_order_id,'order_number',v_order_number,'subtotal',v_subtotal,
  'currency_code',v_currency,'status','pending',
  'delivery_distance_km',p_delivery_distance_km,
  'delivery_fee',coalesce(p_delivery_fee,0),'total',v_total
 );
end;
$function$;

revoke all on function public.place_store_order_routed(uuid,uuid,jsonb,text,text,text,text,text,text,float8,float8,float8,numeric,numeric) from public, anon, authenticated;
grant execute on function public.place_store_order_routed(uuid,uuid,jsonb,text,text,text,text,text,text,float8,float8,float8,numeric,numeric) to service_role;

commit;