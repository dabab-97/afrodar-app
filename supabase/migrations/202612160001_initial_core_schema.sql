-- Afrodar App initial core schema
-- Migration: 202612160001
-- Target: Supabase PostgreSQL
-- Scope: identity/profile, one-store-per-user, products, settings, support,
--        blocks, subscription requests, country currency map, FX display cache.
-- This migration does NOT implement orders, payments, chat, feed, calls,
-- identity-document storage, or subscription payment/approval workflows.

begin;

-- Keep updated_at reliable for every update.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$;
revoke all on function public.set_updated_at() from public;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  country_code char(2),
  preferred_language text not null default 'ar'
    check (preferred_language in ('ar', 'en')),
  theme_preference text not null default 'system'
    check (theme_preference in ('system', 'light', 'dark')),
  account_status text not null default 'active'
    check (account_status in ('active', 'restricted', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_country_code_format check (
    country_code is null or country_code ~ '^[A-Z]{2}$'
  )
);

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create table if not exists public.personal_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  birthdate date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger personal_profiles_set_updated_at before update on public.personal_profiles
  for each row execute function public.set_updated_at();

create table if not exists public.business_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
  store_name text not null,
  description text not null default '',
  country_code char(2) not null,
  city text,
  contact_phone text,
  merchant_level text not null default 'small'
    check (merchant_level in ('small', 'large')),
  publication_status text not null default 'draft'
    check (publication_status in ('draft', 'published', 'suspended')),
  hide_phone boolean not null default true,
  who_sees text not null default 'everyone',
  hide_last_seen boolean not null default false,
  who_can_message text not null default 'everyone',
  who_can_see_products text not null default 'everyone',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint business_profiles_country_code_format check (
    country_code ~ '^[A-Z]{2}$'
  )
);

create trigger business_profiles_set_updated_at before update on public.business_profiles
  for each row execute function public.set_updated_at();

create table if not exists public.merchant_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  notifications_enabled boolean not null default true,
  notify_orders boolean not null default true,
  notify_chats boolean not null default true,
  notify_offers boolean not null default true,
  font_size text not null default 'medium'
    check (font_size in ('small', 'medium', 'large')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger merchant_settings_set_updated_at before update on public.merchant_settings
  for each row execute function public.set_updated_at();

create table if not exists public.merchant_products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.business_profiles(id) on delete cascade,
  name text not null,
  description text not null default '',
  price numeric(18, 4) not null check (price >= 0),
  currency_code char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  quantity integer not null default 0 check (quantity >= 0),
  product_condition text,
  country_code char(2),
  city text,
  min_order integer not null default 1 check (min_order > 0),
  category text,
  wholesale_price numeric(18, 4) check (wholesale_price is null or wholesale_price >= 0),
  retail_price numeric(18, 4) check (retail_price is null or retail_price >= 0),
  publication_status text not null default 'draft'
    check (publication_status in ('draft', 'published', 'archived')),
  moderation_status text not null default 'pending'
    check (moderation_status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger merchant_products_set_updated_at before update on public.merchant_products
  for each row execute function public.set_updated_at();

create index if not exists merchant_products_business_created_idx
  on public.merchant_products (business_id, created_at desc);
create index if not exists merchant_products_publication_idx
  on public.merchant_products (publication_status, moderation_status);

-- Keep updated_at reliable for every update.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$;
revoke all on function public.set_updated_at() from public;

create table if not exists public.blocked_users (
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  blocked_user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_user_id, blocked_user_id),
  constraint blocked_users_no_self_block check (owner_user_id <> blocked_user_id)
);

create table if not exists public.subscription_requests (
  id uuid primary key default gen_random_uuid(),
  requester_user_id uuid not null references auth.users(id) on delete cascade,
  business_id uuid references public.business_profiles(id) on delete set null,
  requested_level text check (requested_level in ('small', 'large')),
  plan_code text,
  status text not null default 'pending'
    check (status in ('pending', 'under_review', 'approved', 'rejected', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger subscription_requests_set_updated_at before update on public.subscription_requests
  for each row execute function public.set_updated_at();

create index if not exists subscription_requests_requester_idx
  on public.subscription_requests (requester_user_id, created_at desc);

create table if not exists public.support_requests (
  id uuid primary key default gen_random_uuid(),
  requester_user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null default 'Support request',
  message text not null check (length(trim(message)) > 0),
  status text not null default 'open'
    check (status in ('open', 'in_progress', 'resolved', 'closed')),
  assigned_staff_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger support_requests_set_updated_at before update on public.support_requests
  for each row execute function public.set_updated_at();

create index if not exists support_requests_requester_idx
  on public.support_requests (requester_user_id, created_at desc);
create index if not exists support_requests_assigned_idx
  on public.support_requests (assigned_staff_user_id, status);

-- Configurable ISO country -> ISO 4217 currency mapping. Populate/maintain
-- through trusted administrative migrations; users cannot change the mapping.
create table if not exists public.country_currency_map (
  country_code char(2) primary key check (country_code ~ '^[A-Z]{2}$'),
  currency_code char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  updated_at timestamptz not null default now()
);

-- One latest cached observation per pair. Backend/service role only; never
-- use these indicative display rates for checkout or settlement.
create table if not exists public.fx_rates (
  base_currency char(3) not null check (base_currency ~ '^[A-Z]{3}$'),
  quote_currency char(3) not null check (quote_currency ~ '^[A-Z]{3}$'),
  rate numeric(24, 12) not null check (rate > 0),
  rate_date date not null,
  provider text not null,
  source jsonb,
  fetched_at timestamptz not null default now(),
  primary key (base_currency, quote_currency),
  constraint fx_rates_not_identity_pair check (base_currency <> quote_currency)
);

-- Enable RLS on every application table. No broad authenticated/anonymous
-- policies are created; policies below grant only explicit owner operations.
alter table public.profiles enable row level security;
alter table public.personal_profiles enable row level security;
alter table public.business_profiles enable row level security;
alter table public.merchant_settings enable row level security;
alter table public.merchant_products enable row level security;
alter table public.blocked_users enable row level security;
alter table public.subscription_requests enable row level security;
alter table public.support_requests enable row level security;
alter table public.country_currency_map enable row level security;
alter table public.fx_rates enable row level security;

-- Remove default client table access before granting narrowly scoped access.
revoke all on public.profiles, public.personal_profiles, public.business_profiles,
  public.merchant_settings, public.merchant_products, public.blocked_users,
  public.subscription_requests, public.support_requests,
  public.country_currency_map, public.fx_rates from anon, authenticated;

-- Profiles: a user can only read and change their own safe preferences.
grant select on public.profiles to authenticated;
grant insert (id, display_name, country_code, preferred_language, theme_preference)
  on public.profiles to authenticated;
grant update (display_name, country_code, preferred_language, theme_preference)
  on public.profiles to authenticated;

create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Optional private personal details.
grant select, insert, update, delete on public.personal_profiles to authenticated;
create policy personal_profiles_owner_all on public.personal_profiles
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Business/store rows are private through direct table access; public fields
-- are exposed only by the explicit views below.
grant select, delete on public.business_profiles to authenticated;
grant insert (store_name, description, country_code, city, contact_phone,
  hide_phone, who_sees, hide_last_seen, who_can_message, who_can_see_products)
  on public.business_profiles to authenticated;
grant update (store_name, description, country_code, city, contact_phone,
  publication_status, hide_phone, who_sees, hide_last_seen, who_can_message,
  who_can_see_products) on public.business_profiles to authenticated;
create policy business_profiles_owner_all on public.business_profiles
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Public visitors may read only explicitly allowlisted columns for published stores.
grant select (id, store_name, description, country_code, city, merchant_level,
  created_at, publication_status) on public.business_profiles to anon, authenticated;
create policy business_profiles_public_published on public.business_profiles
  for select to anon, authenticated
  using (publication_status = 'published');

grant select, insert, update, delete on public.merchant_settings to authenticated;
create policy merchant_settings_owner_all on public.merchant_settings
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant select, delete on public.merchant_products to authenticated;
grant insert (business_id, name, description, price, currency_code, quantity,
  product_condition, country_code, city, min_order, category, wholesale_price,
  retail_price, publication_status) on public.merchant_products to authenticated;
grant update (name, description, price, currency_code, quantity, product_condition,
  country_code, city, min_order, category, wholesale_price, retail_price,
  publication_status) on public.merchant_products to authenticated;
create policy merchant_products_owner_all on public.merchant_products
  for all to authenticated
  using (
    exists (
      select 1 from public.business_profiles b
      where b.id = merchant_products.business_id
        and b.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.business_profiles b
      where b.id = merchant_products.business_id
        and b.user_id = (select auth.uid())
    )
  );

-- Public visitors can read only published, approved products and allowlisted columns.
grant select (id, business_id, name, description, price, currency_code,
  product_condition, country_code, city, category, created_at,
  publication_status, moderation_status)
  on public.merchant_products to anon, authenticated;
create policy merchant_products_public_approved on public.merchant_products
  for select to anon, authenticated
  using (
    publication_status = 'published'
    and moderation_status = 'approved'
    and exists (
      select 1 from public.business_profiles b
      where b.id = merchant_products.business_id
        and b.publication_status = 'published'
    )
  );

grant select, insert, delete on public.blocked_users to authenticated;
create policy blocked_users_owner_all on public.blocked_users
  for all to authenticated
  using (owner_user_id = (select auth.uid()))
  with check (owner_user_id = (select auth.uid()));

grant select on public.subscription_requests to authenticated;
grant insert (requester_user_id, business_id, requested_level, plan_code)
  on public.subscription_requests to authenticated;
create policy subscription_requests_owner_select on public.subscription_requests
  for select to authenticated using (requester_user_id = (select auth.uid()));
create policy subscription_requests_owner_insert on public.subscription_requests
  for insert to authenticated with check (requester_user_id = (select auth.uid()));

-- Ticket submitter can create/read only their own ticket. Status and staff
-- assignment changes are reserved for trusted support tooling (service role).
grant select on public.support_requests to authenticated;
grant insert (requester_user_id, subject, message)
  on public.support_requests to authenticated;
create policy support_requests_owner_select on public.support_requests
  for select to authenticated using (requester_user_id = (select auth.uid()));
create policy support_requests_owner_insert on public.support_requests
  for insert to authenticated with check (requester_user_id = (select auth.uid()));

-- Country currency map is public reference data; writes remain trusted-only.
grant select on public.country_currency_map to anon, authenticated;
create policy country_currency_map_public_read on public.country_currency_map
  for select to anon, authenticated using (true);

-- FX cache has RLS but no client grants/policies: service role/backend only.
grant all on public.fx_rates to service_role;

-- Explicit public allowlist views. They intentionally omit contact phone,
-- owner user IDs, private settings and all non-public account data.
create or replace view public.public_store_directory
with (security_barrier = true, security_invoker = true) as
select
  b.id as store_id,
  b.store_name,
  b.description,
  b.country_code,
  b.city,
  b.merchant_level,
  b.created_at
from public.business_profiles b
where b.publication_status = 'published';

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
  p.created_at
from public.merchant_products p
join public.business_profiles b on b.id = p.business_id
where p.publication_status = 'published'
  and p.moderation_status = 'approved'
  and b.publication_status = 'published';

revoke all on public.public_store_directory, public.public_marketplace_products from public;
grant select on public.public_store_directory, public.public_marketplace_products to anon, authenticated;

commit;
