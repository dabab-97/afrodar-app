-- Save merchant GPS coordinates and calculate buyer-to-store distance for orders.
begin;
alter table public.business_profiles
 add column if not exists store_latitude double precision,
 add column if not exists store_longitude double precision,
 add column if not exists store_location_accuracy_meters double precision;
alter table public.business_profiles drop constraint if exists business_profiles_store_coordinates_check,
 add constraint business_profiles_store_coordinates_check check (
  (store_latitude is null and store_longitude is null and store_location_accuracy_meters is null)
  or (store_latitude is not null and store_longitude is not null
   and store_latitude between -90 and 90 and store_longitude between -180 and 180
   and (store_location_accuracy_meters is null or store_location_accuracy_meters >= 0))
 );
create or replace function public.require_store_location_on_insert()
returns trigger language plpgsql set search_path = pg_catalog
as $guard$
begin
 if new.store_latitude is null or new.store_longitude is null then
  raise exception 'حدد موقع المتجر الجغرافي قبل إكمال التسجيل';
 end if;
 if new.store_latitude not between -90 and 90 or new.store_longitude not between -180 and 180
  or (new.store_location_accuracy_meters is not null and new.store_location_accuracy_meters < 0) then
  raise exception 'إحداثيات موقع المتجر غير صحيحة';
 end if;
 return new;
end;
$guard$;
revoke all on function public.require_store_location_on_insert() from public, anon, authenticated;
drop trigger if exists business_profiles_require_store_location on public.business_profiles;
create trigger business_profiles_require_store_location before insert on public.business_profiles
 for each row execute function public.require_store_location_on_insert();
grant insert (store_latitude, store_longitude, store_location_accuracy_meters)
 on public.business_profiles to authenticated;
grant update (store_latitude, store_longitude, store_location_accuracy_meters)
 on public.business_profiles to authenticated;

alter table public.orders
 add column if not exists delivery_distance_km numeric(10,3);
alter table public.orders drop constraint if exists orders_delivery_distance_km_check,
 add constraint orders_delivery_distance_km_check check (delivery_distance_km is null or delivery_distance_km >= 0);
alter table public.orders add column if not exists delivery_latitude double precision,
 add column if not exists delivery_longitude double precision,
 add column if not exists delivery_location_accuracy_meters double precision;
alter table public.orders drop constraint if exists orders_delivery_coordinates_check,
 add constraint orders_delivery_coordinates_check check (
 (delivery_latitude is null and delivery_longitude is null and delivery_location_accuracy_meters is null)
 or (delivery_latitude is not null and delivery_longitude is not null
 and delivery_latitude between -90 and 90 and delivery_longitude between -180 and 180
 and (delivery_location_accuracy_meters is null or delivery_location_accuracy_meters >= 0)));
drop function if exists public.place_store_order(uuid,jsonb,text,text,text,text,text,text,float8,float8,float8);
create function public.place_store_order(
 p_business_id uuid,p_items jsonb,p_customer_name text,p_customer_phone text,p_country_code text,p_city text,
 p_delivery_address text,p_delivery_notes text default '',p_delivery_latitude double precision default null,
 p_delivery_longitude double precision default null,p_delivery_location_accuracy_meters double precision default null)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare
 v_user_id uuid:=auth.uid(); v_order_id uuid; v_order_number text; v_currency char(3);
 v_subtotal numeric(14,2):=0; v_item jsonb; v_product public.merchant_products%rowtype; v_qty integer;
 v_store_latitude double precision; v_store_longitude double precision; v_delivery_distance_km numeric(10,3);
begin
 if v_user_id is null then raise exception 'يجب تسجيل الدخول لإتمام الطلب'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'السلة فارغة'; end if;
 if char_length(btrim(coalesce(p_customer_name,'')))<2 or char_length(btrim(coalesce(p_customer_phone,'')))<5
 or char_length(btrim(coalesce(p_city,'')))<1 or char_length(btrim(coalesce(p_delivery_address,'')))<3
 or p_country_code !~ '^[A-Z]{2}$' then raise exception 'أكمل بيانات التوصيل بصورة صحيحة'; end if;
 if (p_delivery_latitude is null)<>(p_delivery_longitude is null) then raise exception 'إحداثيات الموقع غير مكتملة'; end if;
 if p_delivery_latitude is not null and (p_delivery_latitude not between -90 and 90
 or p_delivery_longitude not between -180 and 180
 or (p_delivery_location_accuracy_meters is not null and p_delivery_location_accuracy_meters<0))
 then raise exception 'إحداثيات الموقع غير صحيحة'; end if;
 select store_latitude,store_longitude into v_store_latitude,v_store_longitude
 from public.business_profiles where id=p_business_id and publication_status='published';
 if not found then raise exception 'المتجر غير متاح للطلب حالياً'; end if;
 if v_store_latitude is null or v_store_longitude is null then
  raise exception 'التاجر لم يحدد موقع متجره الجغرافي بعد. اطلب منه تحديث الموقع.';
 end if;
 if p_delivery_latitude is not null then
  v_delivery_distance_km:=round((6371.0088*2*asin(sqrt(least(1,greatest(0,
   power(sin(radians(p_delivery_latitude-v_store_latitude)/2),2)
   +cos(radians(v_store_latitude))*cos(radians(p_delivery_latitude))
   *power(sin(radians(p_delivery_longitude-v_store_longitude)/2),2)
  )))))::numeric,3);
 end if;
 select currency_code into v_currency from public.merchant_products where business_id=p_business_id
 and publication_status='published' and moderation_status='approved' order by created_at limit 1;
 if v_currency is null then raise exception 'لا توجد منتجات متاحة في المتجر'; end if;
 v_order_number:='AFD-'||to_char(now(),'YYYYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
 insert into public.orders(order_number,buyer_user_id,business_id,customer_name,customer_phone,country_code,city,
 delivery_address,delivery_notes,payment_method,currency_code,subtotal,delivery_latitude,delivery_longitude,delivery_location_accuracy_meters,delivery_distance_km)
 values(v_order_number,v_user_id,p_business_id,btrim(p_customer_name),btrim(p_customer_phone),p_country_code,
 btrim(p_city),btrim(p_delivery_address),coalesce(p_delivery_notes,''),'cash_on_delivery',v_currency,0,
 p_delivery_latitude,p_delivery_longitude,p_delivery_location_accuracy_meters,v_delivery_distance_km) returning id into v_order_id;
 for v_item in select value from jsonb_array_elements(p_items) loop
 if (v_item->>'product_id') is null or (v_item->>'quantity') !~ '^[0-9]+$' then raise exception 'بيانات منتج غير صحيحة'; end if;
 v_qty:=(v_item->>'quantity')::integer;
 select * into v_product from public.merchant_products where id=(v_item->>'product_id')::uuid and business_id=p_business_id
 and publication_status='published' and moderation_status='approved' for update;
 if not found then raise exception 'أحد المنتجات لم يعد متاحاً'; end if;
 if v_qty<v_product.min_order then raise exception 'الكمية أقل من الحد الأدنى للطلب: %',v_product.name; end if;
 if v_qty>v_product.quantity then raise exception 'الكمية المطلوبة غير متوفرة: %',v_product.name; end if;
 if v_product.currency_code<>v_currency then raise exception 'عملة المنتجات داخل الطلب غير متطابقة'; end if;
 insert into public.order_items(order_id,product_id,product_name,unit_price,quantity,line_total)
 values(v_order_id,v_product.id,v_product.name,v_product.price,v_qty,v_product.price*v_qty);
 v_subtotal:=v_subtotal+v_product.price*v_qty;
 update public.merchant_products set quantity=quantity-v_qty,updated_at=now() where id=v_product.id;
 end loop;
 update public.orders set subtotal=v_subtotal where id=v_order_id;
 return jsonb_build_object('order_id',v_order_id,'order_number',v_order_number,'subtotal',v_subtotal,'currency_code',v_currency,'status','pending','delivery_distance_km',v_delivery_distance_km);
end;
$function$;
revoke all on function public.place_store_order(uuid,jsonb,text,text,text,text,text,text,float8,float8,float8) from public,anon;
grant execute on function public.place_store_order(uuid,jsonb,text,text,text,text,text,text,float8,float8,float8) to authenticated;
commit;
