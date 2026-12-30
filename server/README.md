# StockPilot 360 API

## Local setup

1. Copy `.env.example` to `.env` and configure `DATABASE_URL` and `BETTER_AUTH_URL`.
   The API must use the same database as the client auth application.
2. Copy `client/.env.example` to `client/.env.local` (used by Next.js, the
   Prisma CLI, and the demo seed) and set matching database and auth values,
   plus `NEXT_PUBLIC_API_URL=http://localhost:5000`.
3. Apply the additive schema migration from `client/` with `npx prisma migrate deploy`.
4. Run `npm run dev` from `server/`.

## Demo accounts

For a disposable development database only, run this from `client/` after
applying migrations:

```powershell
$env:SEED_DEMO_USERS = "true"
$env:SEED_DEMO_PASSWORD = "<choose-a-demo-password>"
npm run seed:demo
```

The idempotent seed creates the nine documented demo accounts
(`sa@stockpilot360.demo`, `owner@demotraders.demo`, `admin@demotraders.demo`,
`inventory@demotraders.demo`, `warehouse@demotraders.demo`,
`procurement@demotraders.demo`, `sales@demotraders.demo`,
`finance@demotraders.demo`, `viewer@demotraders.demo`) in "Demo Traders Ltd",
plus a second company/owner (`owner2@demotraders.demo`) for cross-company
isolation tests. The demo password comes only from `SEED_DEMO_PASSWORD` and is
not stored in source code. Existing demo accounts are not re-provisioned with a
new password. Login form prefill can be enabled only in a disposable demo
environment with `NEXT_PUBLIC_ENABLE_DEMO_CREDENTIALS=true`, `NEXT_PUBLIC_DEMO_EMAIL`
and `NEXT_PUBLIC_DEMO_PASSWORD`.

New companies are created on a 14-day `TRIAL` plan. When the trial expires,
tenant business APIs return `403 TRIAL_EXPIRED`; the Owner (and Org Admin) can
still view `/subscription`. Super Admin can update plans with
`PATCH /api/admin/organizations/:organizationId/plan`.

Owner or Org Admin can invite users by email and role through
`POST /api/users/invite`. The response returns an invite link
(`/accept-invite?token=...`) because no mail provider is configured in MVP;
the invited user sets a password on that page and becomes active.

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
