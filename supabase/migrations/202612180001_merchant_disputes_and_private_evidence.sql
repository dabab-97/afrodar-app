-- Private dispute evidence and owner-scoped dispute records.
begin;

create table if not exists public.merchant_disputes (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  order_number text not null check (char_length(btrim(order_number)) between 1 and 80),
  dispute_type text not null check (dispute_type in ('تأخير توصيل المنتج', 'تلف المنتج')),
  delay_days integer null check (delay_days is null or delay_days >= 0),
  expected_delivery_date date null,
  damage_status text null check (damage_status is null or damage_status in ('مكسور', 'متسخ', 'ناقص')),
  description text not null check (char_length(btrim(description)) between 3 and 5000),
  evidence_path text null,
  status text not null default 'قيد المراجعة'
    check (status in ('قيد المراجعة', 'تم الحل', 'مرفوضة')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint merchant_disputes_type_fields_check check (
    (dispute_type = 'تأخير توصيل المنتج'
      and expected_delivery_date is not null
      and damage_status is null)
    or
    (dispute_type = 'تلف المنتج'
      and expected_delivery_date is null
      and delay_days is null)
  ),
  constraint merchant_disputes_evidence_path_check check (
    evidence_path is null
    or evidence_path like user_id::text || '/' || id::text || '/%'
  )
);

create index if not exists merchant_disputes_user_created_idx
  on public.merchant_disputes (user_id, created_at desc);

alter table public.merchant_disputes enable row level security;
revoke all on public.merchant_disputes from anon, public;
grant select, insert on public.merchant_disputes to authenticated;

drop policy if exists "Users read own disputes" on public.merchant_disputes;
create policy "Users read own disputes"
on public.merchant_disputes
for select to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "Users create own disputes" on public.merchant_disputes;
create policy "Users create own disputes"
on public.merchant_disputes
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (
    evidence_path is null
    or evidence_path like (select auth.uid())::text || '/' || id::text || '/%'
  )
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'dispute-evidence',
  'dispute-evidence',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']::text[]
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']::text[];

drop policy if exists "Users upload own dispute evidence" on storage.objects;
create policy "Users upload own dispute evidence"
on storage.objects
for insert to authenticated
with check (
  bucket_id = 'dispute-evidence'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
);

drop policy if exists "Users read own dispute evidence" on storage.objects;
create policy "Users read own dispute evidence"
on storage.objects
for select to authenticated
using (
  bucket_id = 'dispute-evidence'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Users delete own dispute evidence" on storage.objects;
create policy "Users delete own dispute evidence"
on storage.objects
for delete to authenticated
using (
  bucket_id = 'dispute-evidence'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

commit;
