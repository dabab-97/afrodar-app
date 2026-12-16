-- Applied directly to the hosted Supabase project on 2026-12-17.
-- Replay/audit record only: reconcile hosted migration history before any db push.
GRANT SELECT, INSERT, UPDATE ON TABLE public.business_profiles TO authenticated;
