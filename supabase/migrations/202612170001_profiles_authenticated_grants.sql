-- Allow signed-in users to access only their own profile rows.
-- Row ownership remains enforced by the existing profiles_*_own RLS policies.
GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;
