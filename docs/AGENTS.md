# AGENTS.md — StockPilot 360

Guidelines for AI coding agents working on **StockPilot 360** (multi-tenant inventory, godown, purchase, sales, expiry control, and FIFO/WAC costing SaaS).

---

## 1. Project Overview & Tech Stack

**Repository layout:**
- `client/` — Next.js frontend (App Router, React 19, TypeScript, Tailwind CSS v4, Turbopack, Zod v4, Lucide icons, Better Auth, Prisma v7 with `@prisma/adapter-pg` / `@prisma/adapter-neon`).
- `server/` — Express 5 backend API (TypeScript, CommonJS, `pg`, `jsonwebtoken`, `cookie-parser`, `cors`, `helmet`, `dotenv`).

**Defaults & Conventions:**
- Currency: BDT (`৳`) for demo data; configurable per tenant.
- Timezone: `Asia/Dhaka`.
- Money rounding: **2 decimal places** at line level; reports sum rounded lines. Apply the exact same rule in UI, API, and exports.
- Every requirement traces back to `BRD`, `PRD`, `SRS`, and `RBAC` docs. Do not invent out-of-scope features.

---

## 2. Commands

Run commands inside the appropriate folder (`client/` or `server/`):

### Client (`client/`)
```bash
npm run dev          # Start Next.js dev server
npm run build        # Production build (must pass before finishing)
npm run lint         # ESLint check
npm run seed:demo    # Seed demo users (tsx prisma/seed-demo-users.ts)
```

### Server (`server/`)
```bash
npm run dev                  # Start API with tsx watch server.ts
npm run build                # Compile TypeScript (tsc)
npm test                     # Run tests (tsx --test src/lib/rbac.test.ts)
npm run start                # Run compiled dist/server/server.js
npm run promote:super-admin  # Promote a user to Super Admin
```

---

## 3. Non-Negotiable Security & Multi-Tenant Rules

Every API endpoint and server mutation MUST follow these rules in order:

1. **Authenticate first:** Verify session/token (`better-auth` / JWT). Invalid or expired → `401 Unauthorized`.
2. **Tenant from server session ONLY:** Read `organisation_id` from the authenticated server session. **Never** trust a tenant/organisation ID sent by the browser, query param, or request body.
3. **Server-side RBAC check:** Check the exact `module:action` permission key (e.g., `stock:adjust`, `product:create`). UI hiding is UX only—never security. Missing permission → `403 Forbidden` with:
   ```json
   {
     "code": "PERMISSION_DENIED",
     "message": "You do not have permission to do this action."
   }
   ```
   **Always** write an audit log entry for denied critical attempts.
4. **Tenant ownership check:** When accessing a record by ID, verify `record.organisation_id === session.organisation_id`. If it belongs to another company, deny and **reveal zero fields** of that record.
5. **Super Admin separation:** `Super Admin` has no `organisation_id` and is strictly for platform APIs (`platform:*`, `organisation:suspend`). Super Admin **cannot** call tenant business APIs (e.g., creating POs/sales orders). Tenant roles can never be granted platform permissions.
6. **Last Owner & no-escalation rules:**
   - The last `Owner` of an organisation cannot be removed or demoted.
   - Users creating/editing custom roles can only grant permissions they personally possess.
   - Disabled users must be blocked on the very next request (check status against current DB state).
7. **Secrets:** Never hardcode passwords, API keys, JWT secrets, or real customer data in code, commits, or docs.

---

## 4. Roles & Permission Keys

**9 System Roles:**
`SA` (Super Admin — platform only), `OW` (Owner), `OA` (Org Admin), `IM` (Inventory Manager), `WM` (Warehouse Manager), `PO` (Procurement Officer), `SM` (Sales Manager), `FO` (Finance Officer), `VW` (Viewer / Auditor — read-only).

**Permission Key Format (`module:action`):**
- Organisation / Admin: `organisation:read`, `organisation:update`, `organisation:suspend` (SA), `settings:update`, `subscription:view`, `subscription:manage`, `user:read`, `user:create`, `user:update`, `user:disable`, `role:manage`
- Platform (SA only): `platform:organisation_read`, `platform:suspend`, `platform:plan_manage`, `platform:analytics_read`
- Product: `product:read`, `product:create`, `product:update`, `product:delete`, `product:import`, `product:export`
- Stock: `stock:read`, `stock:adjust`, `stock:count`, `stock:approve_adjustment`
- Godown & Transfer: `warehouse:read`, `warehouse:manage`, `transfer:create`, `transfer:approve`, `transfer:dispatch`, `transfer:receive`
- Purchase: `supplier:read`, `supplier:manage`, `purchase_order:create`, `purchase_order:approve`, `grn:create`, `supplier_payment:create`
- Sales: `sales_order:read`, `sales_order:create`, `sales_order:update`, `reservation:manage`, `dispatch:create`
- Return: `return:create`, `return:inspect`
- Finance / Reports: `finance:read`, `finance:export`, `valuation:read`, `payable:read`, `report:read`, `report:export`, `audit:read`

Keep frontend permission visibility keys identical to backend enforcement keys.

---

## 5. Core Business Rules (Must Never Break)

- **No overselling / negative stock:** `available` stock must never go below `0`. If stock is insufficient, offer partial fulfilment or backorder.
- **Atomic reservation:** Check and reserve stock inside a single database transaction so two users cannot book the same last unit simultaneously.
- **Block bad stock at dispatch:** Never dispatch `expired`, `damaged`, `blocked`, or `quarantine` stock/batches. Return a clear reason with the batch info.
- **Partial means partial:** GRN receiving and sales dispatch update only the confirmed quantity; remaining quantity stays pending.
- **Stock ledger & transactions:** Never edit stock balances directly without a stock book (ledger) entry. Stock balance + ledger + cost layer + audit log MUST be written inside **one DB transaction** (all-or-nothing).
- **Mandatory reason & approval:**
  - Manual stock adjustments require a reason, permission, and confirmation.
  - Stock count adjustments require approval from an authorised person before modifying stock.
  - Transfers cannot be dispatched before approval; discrepancies on receive must be noted.
  - Returns cannot be restocked before inspection (`restock` / `quarantine` / `damaged`).
  - Only approved POs can be received.
- **Plan limits:** Check `users`, `godowns`, and `products` limits before saving. If full, block with an upgrade message and save nothing.
- **Exact formulas:**
  - **Reorder suggestion:** `max(0, Maximum - Available - Pending PO)` (reserved is shown for planning, not subtracted again).
  - **FIFO COGS:** Consume oldest eligible receipt cost layer first (partial layer consumption allowed; never consume expired/blocked layers for sale).
  - **WAC unit cost:** After each receipt/adjustment: `(previous_qty * previous_avg + new_qty * new_cost) / (previous_qty + new_qty)`.
  - **Gross profit:** `Sale value - COGS` for the same issued quantities.
  - **Count variance:** `System quantity - Physical counted quantity`.
- **Segregation of duties:** Where possible, requester and approver (transfers, POs, stock counts) should be different users; always record both user IDs in audit history.

---

## 6. MVP Scope Boundaries (Do Not Build)

Out of scope for MVP 1.0:
- Real online payment gateways (bKash/cards) — only record supplier payments and show demo subscription status.
- Full accounting / General Ledger (GL) software.
- Real barcode/QR scanner hardware integration (only store/search barcode values).
- Native mobile apps (build a responsive web app).
- Big AI/ML demand forecasting systems.

---

## 7. UI/UX & Engineering Standards

- **Validation:** Validate all inputs (quantities > 0, non-negative prices/costs, valid dates, unique SKU per tenant, enums) on the **server** with clear errors—not just in the browser.
- **States on every main screen:** Loading skeleton, helpful empty state with CTA, readable error state with recovery action, and confirmation dialogs for dangerous actions (delete, suspend company, big stock fix).
- **Responsive & accessible:** Must work on mobile, tablet, and desktop. Support keyboard tab order, visible focus rings, and light/dark themes with saved preference.
- **Lists:** Support search, combined filters, sortable columns, and stable pagination (page controls, page size, total count).

---

## 8. How AI Agents Must Work in This Repo

1. **Plan before editing:** For non-trivial changes, explain which files you will touch and why before modifying code.
2. **Minimal diffs:** Only change files strictly needed for the requested task. Do not refactor unrelated code or install new packages without asking first.
3. **Preserve existing patterns:** Match the repository's existing TypeScript, Express 5, Prisma v7, Next.js 16, and Tailwind v4 conventions.
4. **Verify before finishing:**
   - For server changes: run `npm run build` and `npm test` in `server/`.
   - For client changes: run `npm run lint` and `npm run build` in `client/`.
   - Never claim a task is done if tests or builds fail; report exact errors.
5. **Ask when ambiguous:** If a business rule, DB schema change, or API contract is unclear, ask before writing code.
