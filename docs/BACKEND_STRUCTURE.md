# BACKEND_STRUCTURE.md — StockPilot 360 (`server/`)

Strict folder structure and file placement guide for AI agents working inside `server/`.
**Rule:** Follow this structure for every new route, controller, service, middleware, or test.

---

## 1. Directory Map & Purpose

```text
server/
├── scripts/                    # One-off server-side admin/maintenance scripts
│   └── promote-super-admin.ts  # Promote an unassigned ACTIVE account to SUPER_ADMIN
├── src/
│   ├── config/                 # Runtime configuration & DB pool
│   │   └── db.ts               # PostgreSQL `pg` Pool singleton (`getPool()`)
│   ├── controllers/            # Request handlers (validation, DB transactions, JSON response)
│   │   ├── admin.controller.ts         # Super Admin platform endpoints
│   │   ├── organization.controller.ts  # Organization onboarding/creation
│   │   ├── user.controller.ts          # `/me`, users, roles, audit logs
│   │   └── auth.controller.ts          # Placeholder (auth handled by Better Auth on client)
│   ├── lib/                    # Shared pure logic & unit tests
│   │   ├── rbac.ts             # Re-exports RBAC catalogue from `client/src/lib/permissions.ts`
│   │   └── rbac.test.ts        # Node test runner suite (`npm test`)
│   ├── middleware/             # Express middleware chain
│   │   ├── auth.ts             # `authenticate` (session + DB user check) & `requireTenantUser`
│   │   └── permissions.ts      # `requirePermission("<module>:<action>")` + audit denied log
│   ├── models/                 # Unused placeholder (`User.model.ts`) — server uses `pg` SQL queries
│   ├── routes/                 # Express Router definitions mounted in `src/app.ts`
│   │   ├── admin.routes.ts         # Mounted at `/api/admin`
│   │   ├── organization.routes.ts  # Mounted at `/api/organizations`
│   │   └── user.routes.ts          # Mounted at `/api`
│   ├── services/               # Reusable business/domain services
│   │   └── audit.ts            # `recordDenied()` audit log writer
│   ├── types/                  # TypeScript global augmentations
│   │   └── express.d.ts        # Adds `request.auth` typing to Express `Request`
│   └── app.ts                  # Express app, Helmet, CORS, JSON, cookies, route mounts, error handler
├── server.ts                   # Entry point (loads `.env`, starts HTTP listener on `PORT`)
├── package.json                # Scripts & dependencies
├── tsconfig.json               # TypeScript compiler config (output to `dist/`)
└── README.md                   # Local setup & demo accounts guide
```

---

## 2. Where to Put New Files (Strict Rules for AI)

| What you are creating | Put it here | Rule |
|---|---|---|
| New API route group | `src/routes/<module>.routes.ts` | Mount in `src/app.ts` under `/api/<module>` |
| New request handler | `src/controllers/<module>.controller.ts` | Validate input, enforce tenant scope, return standard `{ code, message }` errors |
| Reusable business logic (e.g., FIFO/WAC engine, reorder calc, reservation) | `src/services/<module>.service.ts` | Keep pure & testable; pass DB `connection` for transactions |
| Auth / RBAC / validation middleware | `src/middleware/<name>.ts` | Never bypass `authenticate`, `requireTenantUser`, `requirePermission` |
| Unit tests for business/RBAC logic | `src/lib/<name>.test.ts` or `src/services/<name>.test.ts` | Run with `tsx --test` |
| Admin / seed / maintenance script | `scripts/<name>.ts` | Never expose as an unauthenticated HTTP route |

---

## 3. Mandatory Patterns for Every New Endpoint

1. **Middleware order:**
   ```ts
   router.post(
     "/",
     authenticate,
     requireTenantUser,
     requirePermission("product:create"),
     createProduct,
   );
   ```
2. **Tenant isolation:** Always filter SQL queries by `request.auth.organizationId`. Never read tenant ID from `req.body`, `req.query`, or `req.params`.
3. **Transactions:** For any write touching stock, ledger, cost layers, balances, or audit logs, use:
   ```ts
   const connection = await getPool().connect();
   try {
     await connection.query("BEGIN");
     // ... all queries + audit_log insert
     await connection.query("COMMIT");
   } catch (error) {
     await connection.query("ROLLBACK");
     throw error;
   } finally {
     connection.release();
   }
   ```
4. **Clean up stray build artifacts:** Notice there are committed `.js`, `.d.ts`, and `.map` files next to `.ts` files in `src/`. **Do not edit `.js` / `.d.ts` / `.map` files manually** — edit only `.ts` files, and run `npm run build` to compile into `dist/`.
5. **Known cleanup note:** Some `.ts` files currently start with a stray `{}` line (`db.ts`, `user.controller.ts`, `user.routes.ts`). Do not copy that pattern into new files.
