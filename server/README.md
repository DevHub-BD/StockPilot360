# StockPilot 360 API

## Local setup

1. Copy `.env.example` to `.env` and configure `DATABASE_URL` and `BETTER_AUTH_URL`.
   The API must use the same database as the client auth application.
2. Copy `client/.env.example` to both `client/.env.local` (Next.js) and
   `client/.env` (Prisma CLI), and set matching database and auth values, plus
   `NEXT_PUBLIC_API_URL=http://localhost:5000`.
3. Apply the additive schema migration from `client/` with `npx prisma migrate deploy`.
4. Run `npm run dev` from `server/`.

## Demo accounts

For a disposable development database only, run this from `client/` after
applying migrations:

```powershell
$env:SEED_DEMO_USERS = "true"
npm run seed:demo
```

The idempotent seed creates the nine
requested demo roles, a second organization with its own Owner, and uses the
demo-only password `StockPilot360-Demo-Only!`. Existing demo accounts are not
re-provisioned with a new password. Enable login form prefill only in this demo
environment with `NEXT_PUBLIC_ENABLE_DEMO_CREDENTIALS=true`.

The demo credentials are public test credentials. Never seed them into a
production database or use this password for a real account.

`/api/me` returns the authenticated user, current tenant, role, and effective
permissions. Protected API routes derive tenant scope from the validated Better
Auth session and current database user record, not from browser-supplied IDs.

New accounts start without a tenant and can create their first organization from
the onboarding screen; that transaction assigns the account the `OWNER` role.
Owner or Org Admin can add an already registered, unassigned account, manage
roles, and disable users from Settings. Custom roles may grant only permissions
the acting user already has. The last active Owner cannot be demoted or disabled.

To promote a separate, already registered account with no organization to platform
Super Admin, set `SUPER_ADMIN_EMAIL` and run `npm run promote:super-admin`.
This is a server-side administrative operation; there is no public role escalation
endpoint.

The current module pages are placeholders. API permission checks are wired for
organization, user, role, audit, and platform-organization operations. Each new
business API must use `authenticate`, `requireTenantUser`, and its specific
`requirePermission` middleware before reading or changing tenant records.
