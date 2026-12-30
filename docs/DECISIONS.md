# DECISIONS.md — StockPilot 360

Single source of truth for **confirmed product decisions** and **open questions** so AI coding agents never guess business rules.

**AI Rule:**
- Follow every **Confirmed** decision strictly.
- For any item marked **Pending Confirmation**, **ask the user** or keep it behind a clear, documented MVP assumption — do not silently invent complex rules.

---

## 1. Confirmed Decisions (Locked by Docs & Codebase)

| # | Topic | Decision | Source |
|---|---|---|---|
| D-01 | Tech Stack | Frontend: Next.js 16 + React 19 + Tailwind v4 + Prisma v7 + Better Auth. Backend: Express 5 + TypeScript + `pg`. | `client/package.json`, `server/package.json` |
| D-02 | Multi-Tenancy | One user belongs to **one organization** in MVP (`user.organizationId`). | `server/src/controllers/organization.controller.ts` |
| D-03 | Super Admin Scope | `SUPER_ADMIN` has `organizationId = NULL` and can only access platform APIs (`/api/admin/*`). Cannot access tenant business APIs. | `server/src/middleware/auth.ts`, `RBAC` |
| D-04 | Tenant Context | `organizationId` always comes from server session + DB record, never from client body/query/params. | `server/src/middleware/auth.ts` |
| D-05 | Role Model | 9 system roles (`SUPER_ADMIN`, `OWNER`, `ORG_ADMIN`, `INVENTORY_MANAGER`, `WAREHOUSE_MANAGER`, `PROCUREMENT_OFFICER`, `SALES_MANAGER`, `FINANCE_OFFICER`, `VIEWER`) + custom org roles. | `server/src/lib/rbac.ts` |
| D-06 | Last Owner Rule | The last active `OWNER` of an organization cannot be demoted or disabled. | `server/src/controllers/user.controller.ts` |
| D-07 | Self-Disable Rule | A user cannot disable their own account. | `server/src/controllers/user.controller.ts` |
| D-08 | Privilege Escalation | Users can only grant permissions they personally possess. Platform permissions can never be assigned to tenant roles. | `server/src/controllers/user.controller.ts` |
| D-09 | User Onboarding | New accounts start with no tenant, create their first org (becoming `OWNER`), or get added by Owner/Org Admin if unassigned. | `server/README.md` |
| D-10 | Currency & Timezone | Demo currency is **BDT (`৳`)**, demo timezone is **`Asia/Dhaka`**. | `BRD 7.3` |
| D-11 | Money Rounding | Money values rounded to **2 decimal places** at line level; reports sum rounded lines. | `SRS 3.12` |
| D-12 | Reorder Formula | `max(0, Maximum Stock − Available Stock − Pending PO qty)`. Reserved stock is not subtracted again. | `BRD 7.3`, `SRS 3.12` |
| D-13 | Costing Methods | Both **FIFO** (oldest eligible receipt layer first) and **WAC** (weighted average updated after receipt) must be supported and match hand calculations. | `BRD BR-31/32`, `SRS 3.9` |
| D-14 | Stock Integrity | No negative available stock, no expired/damaged/blocked dispatch, partial GRN/delivery only updates confirmed qty. | `BRD 10`, `SRS 3.6` |
| D-15 | Transactions | Stock balance + ledger + cost layer + audit log must save in **one DB transaction**. | `SRS 6`, `RBAC 6` |

---

## 2. Open Questions (Pending Team Confirmation)

Update the **Decision** column once the team decides.

| # | Question | Suggested MVP Default | Status | Decision |
|---|---|---|---|---|
| Q-01 | Can one user belong to multiple organizations? | No (single org per user in MVP) | Confirmed | Single org in MVP (see D-02) |
| Q-02 | Can one user have multiple roles in the same org? | No (one primary role per user in MVP) | Pending | |
| Q-03 | Who can invite/add, disable, and reactivate users? | `OWNER` and `ORG_ADMIN` | Confirmed in code | `user:create`, `user:disable` |
| Q-04 | Which Purchase Orders require approval, and who approves them? | Only `OWNER` approves POs (`purchase_order:approve`) | Pending | |
| Q-05 | Who approves stock adjustments & cycle-count variances? | `OWNER` only (`stock:approve_adjustment`) | Pending | |
| Q-06 | Who approves inter-warehouse transfers? | `OWNER` and `WAREHOUSE_MANAGER` | Pending | |
| Q-07 | Can the requester approve their own transfer/PO/adjustment? | Block self-approval when another approver exists | Pending | |
| Q-08 | Exact timing of stock deduction for sales orders? | Reserve on order; deduct on **dispatch** | Pending | |
| Q-09 | Policy when stock is insufficient on sales order? | Offer **partial fulfilment** or **backorder** | Pending | |
| Q-10 | How are reservation expiry and cancellation handled? | Manual release on order cancel; no auto-expiry in MVP | Pending | |
| Q-11 | Exact status enums for PO, GRN, Sales Order, Transfer? | Keep simple linear statuses per SRS workflows | Pending | |
| Q-12 | Which role can record supplier payments vs approve them? | `FINANCE_OFFICER` & `OWNER` record; no separate approval in MVP | Pending | |
| Q-13 | Can `VIEWER` view finance reports? | No by default (only if Owner explicitly shares) | Pending | |
| Q-14 | Holding cost rate for BR-34 / SRS-53? | `1%` per month (configurable in org settings) | Pending | |
| Q-15 | Unit-cost rounding for WAC intermediate values? | Store 4–6 decimals internally, round display/lines to 2 decimals | Pending | |
| Q-16 | Return inspection & FIFO/WAC reversal rules? | Restock adds back at original issue cost; damaged/quarantine excluded from sellable | Pending | |
| Q-17 | What remains visible when an organization is suspended? | All tenant access blocked (`403 ORGANIZATION_SUSPENDED`); Super Admin can view | Confirmed in code | Blocked on API |
| Q-18 | What happens if a plan is downgraded below current usage? | Keep existing data; block creating new records until within limit | Pending | |
| Q-19 | Trial duration and exact plan limits (users, godowns, products)? | Define Free/Trial, Starter, Pro limits before implementing F-05 | Pending | |
| Q-20 | Subscription payments in MVP? | Manual / demo status only (no real payment gateway) | Confirmed | Out of scope for MVP |
| Q-21 | Deployment target for Day 5 demo? | Early deploy by Day 3 + local backup README | Pending | |
