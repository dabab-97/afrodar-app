-- Remove broad default grants and expose only the operations needed by each role.
revoke all privileges on table public.reel_likes, public.reel_comments from anon, authenticated, service_role, public;
grant select on table public.reel_likes, public.reel_comments to anon, authenticated;
grant insert, delete on table public.reel_likes, public.reel_comments to authenticated;
grant all privileges on table public.reel_likes, public.reel_comments to service_role;
