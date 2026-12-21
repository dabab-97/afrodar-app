-- Ensure a location is stored as a complete coordinate pair.
alter table public.orders
  drop constraint if exists orders_delivery_coordinates_check,
  add constraint orders_delivery_coordinates_check check (
    (delivery_latitude is null and delivery_longitude is null and delivery_location_accuracy_meters is null)
    or (
      delivery_latitude is not null
      and delivery_longitude is not null
      and delivery_latitude between -90 and 90
      and delivery_longitude between -180 and 180
      and (delivery_location_accuracy_meters is null or delivery_location_accuracy_meters >= 0)
    )
  );
