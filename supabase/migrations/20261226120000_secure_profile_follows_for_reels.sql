-- Secure profile follow relationships for the TikTok-style Reels experience.
create index if not exists profile_follows_follower_created_idx on public.profile_follows (follower_user_id, created_at desc);
create index if not exists profile_follows_followed_created_idx on public.profile_follows (followed_user_id, created_at desc);
alter table public.profile_follows enable row level security;
drop policy if exists profile_follows_read_authenticated on public.profile_follows;
drop policy if exists profile_follows_insert_self on public.profile_follows;
drop policy if exists profile_follows_delete_self on public.profile_follows;
revoke all on table public.profile_follows from anon;
grant select, insert, delete on table public.profile_follows to authenticated;
drop policy if exists profile_follows_read_participant on public.profile_follows;
create policy profile_follows_read_participant on public.profile_follows for select to authenticated
using ((select auth.uid()) = follower_user_id or (select auth.uid()) = followed_user_id);
drop policy if exists profile_follows_insert_own on public.profile_follows;
create policy profile_follows_insert_own on public.profile_follows for insert to authenticated
with check (
  follower_user_id = (select auth.uid()) and followed_user_id <> (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = followed_user_id and p.account_status = 'active')
  and not exists (select 1 from public.blocked_users b
    where (b.owner_user_id = (select auth.uid()) and b.blocked_user_id = followed_user_id)
       or (b.owner_user_id = followed_user_id and b.blocked_user_id = (select auth.uid())))
);
drop policy if exists profile_follows_delete_own on public.profile_follows;
create policy profile_follows_delete_own on public.profile_follows for delete to authenticated
using (follower_user_id = (select auth.uid()));
