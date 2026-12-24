-- Persist reel likes and comments with owner-scoped write access.
create table if not exists public.reel_likes (
  reel_id uuid not null references public.reels(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (reel_id, user_id)
);
create index if not exists reel_likes_user_created_idx on public.reel_likes (user_id, created_at desc);

create table if not exists public.reel_comments (
  id uuid primary key default gen_random_uuid(),
  reel_id uuid not null references public.reels(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (char_length(btrim(content)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists reel_comments_reel_created_idx on public.reel_comments (reel_id, created_at asc);
create index if not exists reel_comments_user_created_idx on public.reel_comments (user_id, created_at desc);

alter table public.reel_likes enable row level security;
alter table public.reel_comments enable row level security;
grant select on public.reel_likes, public.reel_comments to anon, authenticated;
grant insert, delete on public.reel_likes to authenticated;
grant insert, delete on public.reel_comments to authenticated;

create policy reel_likes_read_public_reels on public.reel_likes for select to anon, authenticated using (
  exists (select 1 from public.reels r where r.id = reel_id and r.status = 'published' and r.visibility = 'everyone')
  or exists (select 1 from public.reels r where r.id = reel_id and r.user_id = (select auth.uid()))
);
create policy reel_likes_insert_own on public.reel_likes for insert to authenticated with check (
  user_id = (select auth.uid()) and exists (select 1 from public.reels r where r.id = reel_id and r.status = 'published' and r.visibility = 'everyone')
);
create policy reel_likes_delete_own on public.reel_likes for delete to authenticated using (user_id = (select auth.uid()));

create policy reel_comments_read_public_reels on public.reel_comments for select to anon, authenticated using (
  exists (select 1 from public.reels r where r.id = reel_id and r.status = 'published' and r.visibility = 'everyone')
  or exists (select 1 from public.reels r where r.id = reel_id and r.user_id = (select auth.uid()))
);
create policy reel_comments_insert_own on public.reel_comments for insert to authenticated with check (
  user_id = (select auth.uid()) and exists (select 1 from public.reels r where r.id = reel_id and r.status = 'published' and r.visibility = 'everyone')
);
create policy reel_comments_delete_own on public.reel_comments for delete to authenticated using (user_id = (select auth.uid()));
