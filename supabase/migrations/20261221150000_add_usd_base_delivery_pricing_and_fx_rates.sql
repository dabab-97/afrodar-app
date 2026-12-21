begin;

create table if not exists public.platform_delivery_pricing (
  id smallint primary key default 1 check (id = 1),
  usd_price_per_km numeric(14,4) not null default 0 check (usd_price_per_km >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.platform_delivery_pricing enable row level security;
revoke all on public.platform_delivery_pricing from public, anon, authenticated;
grant select, insert, update, delete on public.platform_delivery_pricing to service_role;

create table if not exists public.platform_fx_rates (
  currency_code char(3) primary key check (currency_code ~ '^[A-Z]{3}$'),
  rate_per_usd numeric(20,8) not null check (rate_per_usd > 0),
  rate_date date not null,
  source text not null,
  source_url text,
  fetched_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.platform_fx_rates enable row level security;
revoke all on public.platform_fx_rates from public, anon, authenticated;
grant select, insert, update, delete on public.platform_fx_rates to service_role;

alter table public.orders
  add column if not exists delivery_fx_rate numeric(20,8),
  add column if not exists delivery_fx_source text,
  add column if not exists delivery_fx_rate_date date;

insert into public.platform_delivery_pricing(id, usd_price_per_km)
values (1, 0)
on conflict (id) do nothing;

commit;
