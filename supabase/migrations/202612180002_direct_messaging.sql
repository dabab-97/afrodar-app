-- Afrodar direct messaging: authenticated one-to-one conversations and persistent text messages.
begin;

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  participant_one uuid not null references auth.users(id) on delete cascade,
  participant_two uuid not null references auth.users(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  constraint conversations_distinct_participants check (participant_one <> participant_two),
  constraint conversations_ordered_participants check (participant_one < participant_two),
  constraint conversations_direct_pair_unique unique (participant_one, participant_two)
);
create index if not exists conversations_participant_one_last_idx on public.conversations (participant_one, last_message_at desc);
create index if not exists conversations_participant_two_last_idx on public.conversations (participant_two, last_message_at desc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint messages_body_length check (length(btrim(body)) between 1 and 4000)
);
create index if not exists messages_conversation_created_idx on public.messages (conversation_id, created_at asc);
create index if not exists messages_unread_idx on public.messages (conversation_id, read_at) where read_at is null;

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
revoke all on public.conversations, public.messages from anon, authenticated;
grant select on public.conversations, public.messages to authenticated;
grant insert (conversation_id, sender_id, body) on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;

drop policy if exists conversations_participant_read on public.conversations;
create policy conversations_participant_read on public.conversations for select to authenticated
  using ((select auth.uid()) in (participant_one, participant_two));
drop policy if exists messages_participant_read on public.messages;
create policy messages_participant_read on public.messages for select to authenticated
  using (exists (select 1 from public.conversations c where c.id = messages.conversation_id and (select auth.uid()) in (c.participant_one, c.participant_two)));
drop policy if exists messages_sender_insert on public.messages;
create policy messages_sender_insert on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and exists (select 1 from public.conversations c where c.id = messages.conversation_id and (select auth.uid()) in (c.participant_one, c.participant_two)));
drop policy if exists messages_recipient_read_receipt on public.messages;
create policy messages_recipient_read_receipt on public.messages for update to authenticated
  using (sender_id <> (select auth.uid()) and exists (select 1 from public.conversations c where c.id = messages.conversation_id and (select auth.uid()) in (c.participant_one, c.participant_two)))
  with check (sender_id <> (select auth.uid()) and exists (select 1 from public.conversations c where c.id = messages.conversation_id and (select auth.uid()) in (c.participant_one, c.participant_two)));

drop policy if exists profiles_select_chat_participant on public.profiles;
create policy profiles_select_chat_participant on public.profiles for select to authenticated
  using (exists (select 1 from public.conversations c where (select auth.uid()) in (c.participant_one, c.participant_two) and profiles.id in (c.participant_one, c.participant_two)));

create or replace function public.create_direct_conversation(p_target_user_id uuid)
returns uuid language plpgsql security definer set search_path = public, auth, pg_temp
as $$
declare v_uid uuid := auth.uid(); v_one uuid; v_two uuid; v_id uuid;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if p_target_user_id is null or p_target_user_id = v_uid then raise exception 'لا يمكن بدء محادثة مع الحساب نفسه.'; end if;
  if not exists (select 1 from public.profiles p where p.id = p_target_user_id and p.account_status = 'active') then raise exception 'الحساب غير متاح للمراسلة.'; end if;
  if exists (select 1 from public.business_profiles b where b.user_id = p_target_user_id and coalesce(b.who_can_message, 'everyone') <> 'everyone') then
    raise exception 'هذا الحساب مقيّد استقبال الرسائل حالياً.';
  end if;
  if exists (select 1 from public.blocked_users b where (b.owner_user_id = v_uid and b.blocked_user_id = p_target_user_id) or (b.owner_user_id = p_target_user_id and b.blocked_user_id = v_uid)) then raise exception 'لا يمكن بدء المحادثة بسبب إعدادات الحظر.'; end if;
  v_one := least(v_uid, p_target_user_id); v_two := greatest(v_uid, p_target_user_id);
  insert into public.conversations(participant_one, participant_two, created_by) values (v_one, v_two, v_uid)
  on conflict (participant_one, participant_two) do nothing;
  select id into v_id from public.conversations where participant_one = v_one and participant_two = v_two;
  return v_id;
end;
$$;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns integer language plpgsql security definer set search_path = public, auth, pg_temp
as $$
declare v_uid uuid := auth.uid(); v_count integer;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from public.conversations c where c.id = p_conversation_id and v_uid in (c.participant_one, c.participant_two)) then raise exception 'Conversation not found'; end if;
  update public.messages set read_at = now() where conversation_id = p_conversation_id and sender_id <> v_uid and read_at is null;
  get diagnostics v_count = row_count; return v_count;
end;
$$;

create or replace function public.touch_conversation_after_message()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
begin update public.conversations set last_message_at = new.created_at where id = new.conversation_id; return new; end;
$$;
revoke all on function public.touch_conversation_after_message() from public, anon, authenticated;
drop trigger if exists messages_touch_conversation on public.messages;
create trigger messages_touch_conversation after insert on public.messages for each row execute function public.touch_conversation_after_message();

revoke all on function public.create_direct_conversation(uuid) from public, anon;
revoke all on function public.mark_conversation_read(uuid) from public, anon;
grant execute on function public.create_direct_conversation(uuid) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
end;
$$;
commit;
