# DATABASE_DESIGN.md — StockPilot 360

PostgreSQL database design combining the **existing tables** used by `client/` (Prisma v7 + Better Auth) and `server/` (`pg`), plus the **planned MVP tables** from BRD/PRD/SRS/RBAC.

**Important:** Prisma (`client/prisma/schema.prisma`) owns schema migrations. Always update `schema.prisma` and run a new migration — never edit old migrations or `src/generated/prisma/`.

---

## 1. Existing Tables (Confirmed in `server/` Queries)

### `organization`
| Column | Type | Notes |
|---|---|---|
| `id` | TEXT (PK) | UUID |
| `name` | TEXT | Company name (2–100 chars) |
| `slug` | TEXT (UNIQUE) | Lowercase kebab-case (3–50 chars) |
| `type` | TEXT | `RETAIL`, `WHOLESALE`, `DISTRIBUTION`, `MANUFACTURING`, `OTHER` |
| `email` | TEXT | Lowercase org contact email |
| `phone` | TEXT | 7–20 chars |
| `ownerId` | TEXT (FK → `user.id`) | Creating owner |
| `status` | TEXT | `ACTIVE` \| `SUSPENDED` |
| `createdAt` | TIMESTAMP | Default `NOW()` |
| `updatedAt` | TIMESTAMP | Updated on change |

### `user` (Better Auth + StockPilot fields)
| Column | Type | Notes |
|---|---|---|
| `id` | TEXT (PK) | Better Auth user ID |
| `name` | TEXT | Full name |
| `email` | TEXT (UNIQUE) | Login email |
| `role` | TEXT | System role name (`OWNER`, `ORG_ADMIN`, ..., `SUPER_ADMIN`) or custom `organization_role.id` |
| `status` | TEXT | `ACTIVE` \| `DISABLED` |
| `organizationId` | TEXT (NULL, FK → `organization.id`) | `NULL` for unassigned users & `SUPER_ADMIN` |
| `createdAt`, `updatedAt` | TIMESTAMP | Timestamps |

### `session` / `account` / `verification`
Managed by **Better Auth**. Disabled users have their rows deleted from `"session"`.

### `organization_role` (Custom Tenant Roles)
| Column | Type | Notes |
|---|---|---|
| `id` | TEXT (PK) | UUID |
| `organizationId` | TEXT (FK → `organization.id`) | Tenant scope |
| `name` | TEXT | Unique per `organizationId` |
| `permissions` | TEXT[] | Array of `module:action` keys (no `platform:*`) |
| `isActive` | BOOLEAN | Default `true` |
| `updatedAt` | TIMESTAMP | Timestamp |

### `audit_log`
| Column | Type | Notes |
|---|---|---|
| `id` | TEXT (PK) | UUID |
| `organizationId` | TEXT (NULL) | `NULL` for platform-level SA events |
| `userId` | TEXT (FK → `user.id`) | Actor |
| `action` | TEXT | e.g., `organization:create`, `user:role_update` |
| `permissionKey` | TEXT (NULL) | e.g., `role:manage`, `platform:suspend` |
| `result` | TEXT | `ALLOWED` \| `DENIED` |
| `details` | JSONB | Extra context (never store passwords/secrets) |
| `createdAt` | TIMESTAMP | Default `NOW()` |

---

## 2. Planned MVP Tables (For Upcoming Modules)

Every tenant-owned table **must** include `"organizationId"` (indexed) and timestamps.

| Table | Key Columns | Key Integrity Rules |
|---|---|---|
| `warehouse` | `id`, `organizationId`, `name`, `address`, `status` | At least 2 godowns supported per demo org |
| `bin` | `id`, `organizationId`, `warehouseId`, `code` | Optional sub-location inside a godown |
| `category` | `id`, `organizationId`, `name`, `parentId` | Optional subcategory hierarchy |
| `product` | `id`, `organizationId`, `categoryId`, `sku`, `barcode`, `name`, `unit`, `buyPrice`, `salePrice`, `minStock`, `maxStock`, `status` | `UNIQUE(organizationId, sku)`. Prices ≥ 0 |
| `stock_batch` | `id`, `organizationId`, `productId`, `warehouseId`, `binId`, `batchNo`, `serialNo`, `expiryDate`, `receivedAt` | Expiry & status control sellability |
| `stock_balance` | `id`, `organizationId`, `productId`, `warehouseId`, `batchId`, `availableQty`, `reservedQty`, `damagedQty`, `blockedQty`, `inTransitQty`, `expiredQty` | `availableQty >= 0` **always** (CHECK constraint) |
| `stock_ledger` | `id`, `organizationId`, `productId`, `warehouseId`, `batchId`, `movementType`, `qty`, `refType`, `refId`, `reason`, `userId`, `createdAt` | Append-only. Every balance change must have a row |
| `cost_layer` | `id`, `organizationId`, `productId`, `warehouseId`, `batchId`, `receivedQty`, `remainingQty`, `unitCost`, `receivedAt` | Used for **FIFO** (`ORDER BY receivedAt ASC`) & valuation |
| `supplier` | `id`, `organizationId`, `name`, `phone`, `email`, `address`, `status` | Many suppliers per org |
| `purchase_order` | `id`, `organizationId`, `supplierId`, `poNumber`, `status`, `createdBy`, `approvedBy`, `totalAmount` | Only approved PO can be received |
| `purchase_order_item` | `id`, `purchaseOrderId`, `productId`, `orderedQty`, `receivedQty`, `unitCost` | `receivedQty <= orderedQty` (unless overridden) |
| `grn` / `grn_item` | `id`, `organizationId`, `purchaseOrderId`, `warehouseId`, `receivedQty`, `damagedQty`, `batchNo`, `expiryDate`, `unitCost` | Partial receiving updates **only** `receivedQty` |
| `supplier_payment` | `id`, `organizationId`, `supplierId`, `purchaseOrderId`, `amount`, `method`, `paidAt`, `recordedBy` | Manual record only (no gateway in MVP) |
| `sales_order` | `id`, `organizationId`, `customerName`, `orderNumber`, `warehouseId`, `status`, `totalAmount`, `createdBy` | Unique order number per org |
| `sales_order_item` | `id`, `salesOrderId`, `productId`, `orderedQty`, `reservedQty`, `dispatchedQty`, `backorderQty`, `unitPrice`, `cogsAmount` | `dispatchedQty + pending = orderedQty` |
| `transfer` / `transfer_item` | `id`, `organizationId`, `fromWarehouseId`, `toWarehouseId`, `status`, `requestedBy`, `approvedBy`, `dispatchedQty`, `receivedQty`, `discrepancyNote` | No dispatch before approval |
| `stock_return` | `id`, `organizationId`, `salesOrderId`, `productId`, `qty`, `disposition`, `inspectedBy`, `reason` | Disposition: `RESTOCK` \| `QUARANTINE` \| `DAMAGED` |
| `stock_count` | `id`, `organizationId`, `warehouseId`, `productId`, `systemQty`, `countedQty`, `varianceQty`, `status`, `countedBy`, `approvedBy` | `varianceQty = systemQty - countedQty` |

---

## 3. Core Database Rules for AI

1. **Tenant Scoping:** Every `SELECT` / `UPDATE` / `DELETE` on tenant tables MUST include `WHERE "organizationId" = $1`.
2. **Negative Stock Prevention:** Add `CHECK ("availableQty" >= 0)` on `stock_balance` and lock rows with `SELECT ... FOR UPDATE` inside transactions during reservation/dispatch.
3. **Money Precision:** Use `NUMERIC(14, 2)` for money totals/line amounts and `NUMERIC(14, 4)` (or `NUMERIC(14, 6)`) for internal unit costs (WAC).
4. **Immutable History:** Never `DELETE` or overwrite rows in `stock_ledger` or `audit_log`.
5. **Indexes:** Add composite indexes starting with `"organizationId"` (e.g., `("organizationId", "sku")`, `("organizationId", "warehouseId", "productId")`, `("organizationId", "createdAt" DESC)`).

