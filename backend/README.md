# Backend

The approved backend foundation is Supabase (PostgreSQL, Auth, Storage, and later Realtime). Afrodar retains its own application logic and API contract.

No Supabase project has been provisioned and no credentials belong in this repository yet.

Before creating tables or implementing endpoints:
1. Complete the UI-to-data inventory.
2. Review entities, relationships, ownership, and roles.
3. Write and test the RLS access matrix.
4. Decide the custom API framework and deployment target.
5. Add versioned migrations and automated security tests.

See:
- `../docs/BACKEND-BUILD-PLAN.md`
- `../docs/SUPABASE-SETUP.md`
- `../docs/ACTIONS-API-CONTRACT.md`

Never commit database passwords, Supabase secret/service-role keys, or production credentials.
