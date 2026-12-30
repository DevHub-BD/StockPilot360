# API_CONTRACT.md — StockPilot 360 (`server/`)

Exact API contract derived from the current Express 5 backend (`server/src/`).
Both `client/` and `server/` **must** follow these exact paths, status codes, error codes, and payload shapes.

---

## 1. Base & Auth Rules

- **Base URL (local):** `http://localhost:5000` (`PORT=5000`)
- **CORS:** Credentials enabled (`credentials: true`). Allowed origins configured via `CLIENT_ORIGINS` (default `http://localhost:3000`).
- **Authentication:** Better Auth session cookie forwarded to `BETTER_AUTH_URL/api/auth/get-session`.
- **Tenant Isolation:** `organizationId` is ALWAYS derived from the authenticated server session + DB user record. Never trust `organizationId`, `organisationId`, or `tenantId` from request body/query/params.
- **Middleware Order (Mandatory for every new tenant API):**
  ```ts
  authenticate -> requireTenantUser -> requirePermission("<module>:<action>") -> controller
  ```

---

## 2. Standard Error Responses

All errors return JSON with `{ code, message }`:

| HTTP Status | `code` | When it happens |
|---|---|---|
| `400` | `INVALID_INPUT` | Missing or invalid request fields |
| `401` | `UNAUTHORIZED` | Missing/invalid session |
| `403` | `ACCOUNT_DISABLED` | Disabled user account |
| `403` | `PERMISSION_DENIED` | Missing permission, tenant mismatch, Super Admin calling tenant API, or privilege escalation |
| `403` | `ORGANIZATION_SUSPENDED` | User belongs to a suspended organization |
| `403` | `CORS_FORBIDDEN` | Request origin not allowed by `CLIENT_ORIGINS` |
| `404` | `NOT_FOUND` | Unknown API route or unsupported method |
| `404` | `ORGANIZATION_NOT_FOUND` | Organization ID does not exist |
| `404` | `USER_NOT_FOUND` | User does not belong to current organization |
| `404` | `ROLE_NOT_FOUND` | Active role does not exist in current organization |
| `404` | `ACCOUNT_NOT_AVAILABLE` | No active, unassigned account found for email |
| `409` | `ORGANIZATION_EXISTS` | User already belongs to an organization |
| `409` | `SLUG_EXISTS` | Organization slug already in use |
| `409` | `ROLE_NAME_EXISTS` | Custom role name already exists in org |
| `409` | `ROLE_IN_USE` | Trying to update, deactivate, or delete a role assigned to users |
| `409` | `LAST_OWNER` | Trying to demote or disable the last active Owner |
| `409` | `SELF_DISABLE` | Trying to disable your own account |
| `429` | `RATE_LIMITED` | API or authentication rate limit exceeded |
| `500` | `INTERNAL_SERVER_ERROR` | Unhandled server error |

Authentication is validated directly against the database `session` table (via the Better Auth session cookie), so the API no longer depends on an internal HTTP call to Better Auth and does not emit `AUTH_SERVICE_UNAVAILABLE`.

---

## 3. Current Implemented Endpoints

### Health
- **`GET /`** (Public)
  - Response `200`: `{ success: true, message: "StockPilot 360 API is running" }`

---

### Current User & Tenant Admin (`/api`)

#### `GET /api/me`
- Middleware: `authenticate`
- Response `200`:
  ```json
  {
    "id": "string",
    "name": "string",
    "email": "string",
    "role": "string",
    "status": "ACTIVE",
    "organizationId": "string | null",
    "organizationName": "string | null",
    "permissions": ["string"]
  }
  ```

#### `GET /api/audit`
- Middleware: `authenticate`, `requireTenantUser`, `requirePermission("audit:read")`
- Response `200`: `{ entries: AuditEntry[] }` (latest 100 entries for session org)
  - Fields: `id`, `action`, `permissionKey`, `result`, `details`, `createdAt`, `actorName`, `actorEmail`

#### `GET /api/users`
- Middleware: `authenticate`, `requireTenantUser`, `requirePermission("user:read")`
- Response `200`: `{ users: [{ id, name, email, role, status, createdAt }] }`

#### `POST /api/users`
- Middleware: `authenticate`, `requireTenantUser`, `requirePermission("user:create")`
- Body: `{ email: string, role: string }` (must be active, unassigned account; `SUPER_ADMIN` blocked)
- Response `201`: `{ user: { id, name, email, role } }`

#### `PATCH /api/users/:userId/role`
- Middleware: `authenticate`, `requireTenantUser`, `requirePermission("role:manage")`
- Body: `{ role: string }` (blocks `SUPER_ADMIN`, escalation, and `LAST_OWNER` demotion)
- Response `200`: `{ userId, role }`

#### `PATCH /api/users/:userId/status`
- Middleware: `authenticate`, `requireTenantUser`, `requirePermission("user:disable")`
- Body: `{ status: "ACTIVE" | "DISABLED" }` (blocks `SELF_DISABLE` and `LAST_OWNER`; deletes active sessions when disabled)
- Response `200`: `{ userId, status }`

#### `GET /api/roles`
- Middleware: `authenticate`, `requireTenantUser`, `requirePermission("role:manage")`
- Response `200`: `{ roles: Role[], permissionCatalog: string[] }` (excludes `platform:*` and `organisation:suspend`)

#### `POST /api/roles`
- Middleware: `authenticate`, `requireTenantUser`, `requirePermission("role:manage")`
- Body: `{ name: string (2-80), permissions: string[] }`
- Response `201`: `{ role: { id, name, permissions, isActive } }`

#### `PATCH /api/roles/:roleId`
- Middleware: `authenticate`, `requireTenantUser`, `requirePermission("role:manage")`
- Body: `{ name: string (2-80), permissions: string[] }`
- Response `200`: `{ roleId, name, permissions }`

#### `PATCH /api/roles/:roleId/deactivate`
- Middleware: `authenticate`, `requireTenantUser`, `requirePermission("role:manage")`
- Response `200`: `{ roleId, isActive: false }` (returns `409 ROLE_IN_USE` if assigned)

#### `DELETE /api/roles/:roleId`
- Middleware: `authenticate`, `requireTenantUser`, `requirePermission("role:manage")`
- Response `204` (No Content; returns `409 ROLE_IN_USE` if assigned)

---

### Organizations (`/api/organizations`)

#### `POST /api/organizations`
- Middleware: `authenticate`
- Body:
  ```json
  {
    "name": "string (2-100)",
    "slug": "string (3-50, lowercase kebab-case)",
    "type": "RETAIL | WHOLESALE | DISTRIBUTION | MANUFACTURING | OTHER",
    "email": "string",
    "phone": "string (7-20)"
  }
  ```
- Forbidden body field: `organizationId` (returns `400 INVALID_INPUT` if sent).
- Blocks users who already belong to an org (`409 ORGANIZATION_EXISTS`) and `SUPER_ADMIN` (`403 PERMISSION_DENIED`).
- Assigns creator role `OWNER` and writes audit log in one DB transaction.
- Response `201`: `{ id, name, slug, type }`

---

### Super Admin Platform (`/api/admin`)

#### `GET /api/admin/organizations`
- Middleware: `authenticate`, `requirePermission("platform:organisation_read")`
- Response `200`: `{ organizations: [{ id, name, slug, type, status, createdAt }] }`

#### `PATCH /api/admin/organizations/:organizationId/status`
- Middleware: `authenticate`, `requirePermission("platform:suspend")`
- Body: `{ status: "ACTIVE" | "SUSPENDED" }`
- Writes audit log in one DB transaction.
- Response `200`: `{ organizationId, status }`

---

## 4. MVP Domain Endpoints (Phases 2–7)

All endpoints below enforce `authenticate -> requireTenantUser -> requirePermission(...)` and scope all queries to `request.auth.organizationId`.

### Products & Categories (`/api/products`)
- `GET /api/products/categories` (`product:read`) — list categories with product count.
- `POST /api/products/categories` (`product:create`) — create category (`{ name, parentId? }`).
- `PATCH /api/products/categories/:categoryId` (`product:update`) — update category.
- `DELETE /api/products/categories/:categoryId` (`product:delete`) — delete category.
- `GET /api/products` (`product:read`) — paginated products (`?search=&categoryId=&status=&page=&pageSize=`), matches name/SKU/barcode.
- `GET /api/products/:productId` (`product:read`) — single product detail.
- `POST /api/products` (`product:create`) — create product (unique SKU per org → `409 SKU_EXISTS`).
- `PATCH /api/products/:productId` (`product:update`) — update product.
- `DELETE /api/products/:productId` (`product:delete`) — delete product (`409 PRODUCT_IN_USE` if referenced).

### Warehouses, Bins & Stock (`/api/warehouses`)
- `GET /api/warehouses` (`warehouse:read`) — list godowns with bin count & stock totals.
- `POST /api/warehouses` (`warehouse:manage`) — create godown.
- `PATCH /api/warehouses/:warehouseId` (`warehouse:manage`) — update godown.
- `DELETE /api/warehouses/:warehouseId` (`warehouse:manage`) — delete godown (`409 WAREHOUSE_IN_USE` if referenced).
- `GET /api/warehouses/:warehouseId/bins` (`warehouse:read`) — list bins for a godown.
- `POST /api/warehouses/:warehouseId/bins` (`warehouse:manage`) — create bin.
- `DELETE /api/warehouses/bins/:binId` (`warehouse:manage`) — delete bin.
- `GET /api/warehouses/stock-balances` (`stock:read`) — live batch-level stock balances (`?warehouseId=&productId=&search=`).
- `GET /api/warehouses/stock-ledger` (`stock:read`) — append-only stock movement ledger (`?warehouseId=&productId=&limit=`).

### Procurement (`/api/procurement`)
- `GET /api/procurement/suppliers` (`supplier:read`) — suppliers with total ordered/paid.
- `POST /api/procurement/suppliers` (`supplier:manage`) — create supplier.
- `PATCH /api/procurement/suppliers/:supplierId` (`supplier:manage`) — update supplier.
- `DELETE /api/procurement/suppliers/:supplierId` (`supplier:manage`) — delete supplier (`409 SUPPLIER_IN_USE`).
- `GET /api/procurement/purchase-orders` (`purchase_order:read`) — POs with line items.
- `POST /api/procurement/purchase-orders` (`purchase_order:create`) — create PO (`PENDING_APPROVAL`).
- `POST /api/procurement/purchase-orders/:poId/approve` (`purchase_order:approve`) — approve PO.
- `GET /api/procurement/grns` (`purchase_order:read`) — list received GRNs.
- `POST /api/procurement/grns` (`grn:create`) — partial/full GRN receipt (single DB transaction: `stock_batch` + `stock_balance` + `stock_ledger` + `cost_layer` + WAC `avgUnitCost` + `audit_log`; blocks unapproved POs & over-receipt).
- `GET /api/procurement/payments` (`supplier:read`) — list supplier payments.
- `POST /api/procurement/payments` (`supplier_payment:create`) — record manual supplier payment (BDT).

### Sales & Fulfillment (`/api/sales`)
- `GET /api/sales` (`sales_order:read`) — list orders with items, COGS, and `grossProfit`.
- `POST /api/sales` (`sales_order:create`) — create `DRAFT` sales order.
- `POST /api/sales/:orderId/reserve` (`reservation:manage`) — atomic stock reservation (`availableQty` → `reservedQty`, remainder → `backorderQty`).
- `POST /api/sales/:orderId/dispatch` (`dispatch:create`) — atomic partial/full dispatch; blocks `EXPIRED`/`DAMAGED`/`BLOCKED`/`QUARANTINE` batches (`409 BATCH_NOT_DISPATCHABLE`), consumes FIFO `cost_layer` rows, records COGS & ledger.
- `POST /api/sales/:orderId/cancel` (`sales_order:update`) — releases remaining `reservedQty` back to `availableQty`.

### Inter-Warehouse Transfers (`/api/transfers`)
- `GET /api/transfers` (`transfer:read`) — list transfers with route & discrepancy notes.
- `POST /api/transfers` (`transfer:create`) — request transfer (`REQUESTED`) between two distinct godowns.
- `POST /api/transfers/:transferId/approve` (`transfer:approve`) — approve transfer (`APPROVED`).
- `POST /api/transfers/:transferId/dispatch` (`transfer:dispatch`) — moves eligible `availableQty` → `inTransitQty` (`IN_TRANSIT`; blocks unapproved transfers).
- `POST /api/transfers/:transferId/receive` (`transfer:receive`) — partial/full receipt clearing `inTransitQty`, adding destination `availableQty`, recording optional `discrepancyNote`.

### Intelligence, Finance & Dashboard
- `GET /api/intelligence/summary` (`intelligence:read`) — low-stock counts, reorder suggestions (`max(0, Max - Available - Pending PO)`), 30-day & expired batch alerts.
- `GET /api/finance/summary` (`finance:read`) — FIFO & WAC valuation, dispatched revenue, COGS, gross profit, margin %, and supplier payables in BDT.
- `GET /api/dashboard/summary` (`authenticate`, `requireTenantUser`) — permission-scoped live BDT KPIs & recent stock/audit activity.
