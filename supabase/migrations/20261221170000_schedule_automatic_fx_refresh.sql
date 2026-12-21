begin;

create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists public.platform_fx_refresh_control (
  id smallint primary key default 1 check (id = 1),
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  last_status text not null default 'never' check (last_status in ('never','running','success','error')),
  last_error text,
  last_source_date date,
  updated_at timestamptz not null default now()
);
alter table public.platform_fx_refresh_control enable row level security;
revoke all on public.platform_fx_refresh_control from public, anon, authenticated;
grant select, insert, update, delete on public.platform_fx_refresh_control to service_role;
insert into public.platform_fx_refresh_control(id) values (1) on conflict (id) do nothing;

select cron.schedule(
  'afrodar-fx-refresh-every-4-hours',
  '0 */4 * * *',
  $job$
    select net.http_post(
      url := 'https://mmdtvoygjlrvofzcxoqz.supabase.co/functions/v1/refresh-fx-rates',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1tZHR2b3lnamxydm9memN4b3F6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMjkyMzUsImV4cCI6MjExMjkwNTIzNX0.jwmBaSoXDtkG_RDd34qDyQCR-flVoXuk9h4GeB5bxNo'
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 20000
    );
  $job$
);

commit;
