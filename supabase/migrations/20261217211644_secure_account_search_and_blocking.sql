create table if not exists public.account_lookup_rate_limits (
  owner_user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0
);
alter table public.account_lookup_rate_limits enable row level security;
revoke all on table public.account_lookup_rate_limits from anon, authenticated;

create or replace function public.search_accounts_for_block(p_query text)
returns table(target_user_id uuid, display_name text, masked_phone text)
language plpgsql security definer set search_path = public, auth, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_query text := btrim(coalesce(p_query, ''));
  v_digits text;
  v_count integer;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if length(v_query) < 3 then raise exception 'اكتب 3 أحرف على الأقل للبحث بالاسم، أو رقم هاتف كامل.'; end if;
  insert into public.account_lookup_rate_limits(owner_user_id, window_started_at, request_count)
  values (v_uid, now(), 1)
  on conflict (owner_user_id) do update
    set request_count = case when public.account_lookup_rate_limits.window_started_at < now() - interval '1 minute' then 1 else public.account_lookup_rate_limits.request_count + 1 end,
        window_started_at = case when public.account_lookup_rate_limits.window_started_at < now() - interval '1 minute' then now() else public.account_lookup_rate_limits.window_started_at end
  returning request_count into v_count;
  if v_count > 20 then raise exception 'تجاوزت عدد محاولات البحث. انتظر دقيقة وحاول تاني.'; end if;
  v_digits := regexp_replace(v_query, '[^0-9]', '', 'g');
  if length(v_digits) >= 7 and v_query ~ '[0-9]' then
    return query
    select u.id, coalesce(nullif(p.display_name, ''), 'مستخدم أفرو دار'),
      '••••' || right(regexp_replace(u.phone, '[^0-9]', '', 'g'), 3)
    from auth.users u join public.profiles p on p.id = u.id
    where u.id <> v_uid and p.account_status = 'active'
      and regexp_replace(coalesce(u.phone, ''), '[^0-9]', '', 'g') = v_digits
    limit 10;
  else
    return query
    select u.id, p.display_name,
      case when coalesce(u.phone, '') = '' then 'رقم غير متاح' else '••••' || right(regexp_replace(u.phone, '[^0-9]', '', 'g'), 3) end
    from public.profiles p join auth.users u on u.id = p.id
    where u.id <> v_uid and p.account_status = 'active'
      and lower(p.display_name) like '%' || lower(v_query) || '%'
    order by p.display_name limit 10;
  end if;
end;
$$;

create or replace function public.block_user_for_current_user(p_target_user_id uuid)
returns void language plpgsql security definer set search_path = public, auth, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_target_user_id is null or p_target_user_id = auth.uid() then raise exception 'Invalid target account'; end if;
  if not exists (select 1 from public.profiles p where p.id = p_target_user_id and p.account_status = 'active') then
    raise exception 'الحساب غير متاح للحظر.';
  end if;
  insert into public.blocked_users(owner_user_id, blocked_user_id)
  values (auth.uid(), p_target_user_id) on conflict (owner_user_id, blocked_user_id) do nothing;
end;
$$;

create or replace function public.unblock_user_for_current_user(p_target_user_id uuid)
returns void language plpgsql security definer set search_path = public, auth, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  delete from public.blocked_users where owner_user_id = auth.uid() and blocked_user_id = p_target_user_id;
end;
$$;

create or replace function public.list_blocked_users_for_current_user()
returns table(target_user_id uuid, display_name text, masked_phone text, blocked_at timestamptz)
language sql security definer set search_path = public, auth, pg_temp
as $$
  select b.blocked_user_id, coalesce(nullif(p.display_name, ''), 'مستخدم أفرو دار'),
    case when coalesce(u.phone, '') = '' then 'رقم غير متاح' else '••••' || right(regexp_replace(u.phone, '[^0-9]', '', 'g'), 3) end,
    b.created_at
  from public.blocked_users b
  left join public.profiles p on p.id = b.blocked_user_id
  left join auth.users u on u.id = b.blocked_user_id
  where b.owner_user_id = auth.uid()
  order by b.created_at desc;
$$;

revoke all on function public.search_accounts_for_block(text) from public, anon;
revoke all on function public.block_user_for_current_user(uuid) from public, anon;
revoke all on function public.unblock_user_for_current_user(uuid) from public, anon;
revoke all on function public.list_blocked_users_for_current_user() from public, anon;
grant execute on function public.search_accounts_for_block(text) to authenticated;
grant execute on function public.block_user_for_current_user(uuid) to authenticated;
grant execute on function public.unblock_user_for_current_user(uuid) to authenticated;
grant execute on function public.list_blocked_users_for_current_user() to authenticated;
