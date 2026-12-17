# Afrodar Admin Moderation

## Initial administrator
The first active administrator is the user's existing Afrodar account. The user explicitly approved assigning this account as the first administrator on 2026-12-17. The account UUID is stored only in the protected database role table, not in the repository.

## Security model
- The browser never receives a service-role or secret API key.
- The Edge Function validates the caller's Supabase Auth access token, then checks `public.admin_users` using a server-only service-role client.
- `admin_users` and `admin_moderation_events` have RLS enabled and no grants to `anon` or `authenticated`; only `service_role` can access them.
- Every moderation request rechecks active admin membership on the server.
- Moderation changes and audit events record the actor, decision, reason, and before/after state.

## Decisions
- Product approval changes `moderation_status` to `approved` and `publication_status` to `published`.
- Product rejection changes `moderation_status` to `rejected` and leaves `publication_status` as `draft`.
- Store approval changes `publication_status` from `draft` to `published`.
- Store rejection changes `publication_status` from `draft` to `suspended`.
- Only pending products and draft stores can be actioned. The admin interface does not change merchant levels or existing published records.

## Deployment
- Supabase project: `mmdtvoygjlrvofzcxoqz`.
- Edge Function: `admin-moderation`, JWT verification enabled.
- Frontend entry: `frontend/admin.html`.
- Open the admin page after signing in to Afrodar in the same browser.
