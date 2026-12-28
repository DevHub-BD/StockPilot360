-- StockPilot 360 MVP Inventory, Procurement, Sales, Transfer & Costing Schema
-- Additive migration: leaves existing Auth/RBAC tables untouched.

-- Enums
CREATE TYPE "batch_status" AS ENUM ('AVAILABLE', 'QUARANTINE', 'DAMAGED', 'BLOCKED', 'EXPIRED');
CREATE TYPE "stock_movement_type" AS ENUM (
  'GRN_RECEIVE',
  'SALES_RESERVE',
  'SALES_UNRESERVE',
  'SALES_DISPATCH',
  'TRANSFER_OUT',
  'TRANSFER_IN',
  'ADJUSTMENT_IN',
  'ADJUSTMENT_OUT',
  'COUNT_ADJUSTMENT',
  'RETURN_RESTOCK',
  'RETURN_QUARANTINE',
  'RETURN_DAMAGED',
  'EXPIRY_WRITEOFF'
);
CREATE TYPE "purchase_order_status" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED');
CREATE TYPE "sales_order_status" AS ENUM ('DRAFT', 'CONFIRMED', 'PARTIALLY_DISPATCHED', 'DISPATCHED', 'BACKORDERED', 'CANCELLED');
CREATE TYPE "transfer_status" AS ENUM ('REQUESTED', 'APPROVED', 'IN_TRANSIT', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED');
CREATE TYPE "return_disposition" AS ENUM ('PENDING', 'RESTOCK', 'QUARANTINE', 'DAMAGED');
CREATE TYPE "stock_count_status" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED');

-- 1. Warehouse
CREATE TABLE "warehouse" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "code" TEXT,
  "address" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "warehouse_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "warehouse_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- 2. Bin
CREATE TABLE "bin" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "description" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "bin_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "bin_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "bin_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "warehouse"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- 3. Category
CREATE TABLE "category" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "parentId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "category_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "category_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "category_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "category"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- 4. Product
CREATE TABLE "product" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "categoryId" TEXT,
  "sku" TEXT NOT NULL,
  "barcode" TEXT,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "unit" TEXT NOT NULL DEFAULT 'pcs',
  "buyPrice" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "salePrice" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "avgUnitCost" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "minStock" INTEGER NOT NULL DEFAULT 0,
  "maxStock" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "product_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "product_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "category"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "product_prices_non_negative" CHECK ("buyPrice" >= 0 AND "salePrice" >= 0 AND "avgUnitCost" >= 0),
  CONSTRAINT "product_thresholds_non_negative" CHECK ("minStock" >= 0 AND "maxStock" >= 0)
);

-- 5. StockBatch
CREATE TABLE "stock_batch" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "binId" TEXT,
  "batchNo" TEXT NOT NULL,
  "serialNo" TEXT,
  "expiryDate" TIMESTAMP(3),
  "status" "batch_status" NOT NULL DEFAULT 'AVAILABLE',
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "stock_batch_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "stock_batch_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "stock_batch_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "stock_batch_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "warehouse"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "stock_batch_binId_fkey" FOREIGN KEY ("binId") REFERENCES "bin"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- 6. StockBalance
CREATE TABLE "stock_balance" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "batchId" TEXT,
  "availableQty" INTEGER NOT NULL DEFAULT 0,
  "reservedQty" INTEGER NOT NULL DEFAULT 0,
  "damagedQty" INTEGER NOT NULL DEFAULT 0,
  "blockedQty" INTEGER NOT NULL DEFAULT 0,
  "inTransitQty" INTEGER NOT NULL DEFAULT 0,
  "expiredQty" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "stock_balance_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "stock_balance_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "stock_balance_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "stock_balance_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "warehouse"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "stock_balance_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "stock_batch"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "stock_balance_non_negative" CHECK (
    "availableQty" >= 0 AND
    "reservedQty" >= 0 AND
    "damagedQty" >= 0 AND
    "blockedQty" >= 0 AND
    "inTransitQty" >= 0 AND
    "expiredQty" >= 0
  )
);

-- 7. StockLedger (append-only)
CREATE TABLE "stock_ledger" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "batchId" TEXT,
  "movementType" "stock_movement_type" NOT NULL,
  "qty" INTEGER NOT NULL,
  "unitCost" DECIMAL(14,4),
  "refType" TEXT,
  "refId" TEXT,
  "reason" TEXT,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_ledger_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "stock_ledger_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "stock_ledger_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "stock_ledger_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "warehouse"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "stock_ledger_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "stock_batch"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "stock_ledger_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- 8. CostLayer (FIFO / Valuation)
CREATE TABLE "cost_layer" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "batchId" TEXT,
  "receivedQty" INTEGER NOT NULL,
  "remainingQty" INTEGER NOT NULL,
  "unitCost" DECIMAL(14,4) NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cost_layer_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cost_layer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "cost_layer_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "cost_layer_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "warehouse"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "cost_layer_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "stock_batch"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "cost_layer_qty_valid" CHECK ("receivedQty" > 0 AND "remainingQty" >= 0 AND "remainingQty" <= "receivedQty"),
  CONSTRAINT "cost_layer_cost_non_negative" CHECK ("unitCost" >= 0)
);

-- 9. Supplier
CREATE TABLE "supplier" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "phone" TEXT,
  "email" TEXT,
  "address" TEXT,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "supplier_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "supplier_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- 10. PurchaseOrder
CREATE TABLE "purchase_order" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "supplierId" TEXT NOT NULL,
  "poNumber" TEXT NOT NULL,
  "status" "purchase_order_status" NOT NULL DEFAULT 'DRAFT',
  "notes" TEXT,
  "totalAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "createdBy" TEXT NOT NULL,
  "approvedBy" TEXT,
  "approvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "purchase_order_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "purchase_order_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "purchase_order_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "purchase_order_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "purchase_order_approvedBy_fkey" FOREIGN KEY ("approvedBy") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- 11. PurchaseOrderItem
CREATE TABLE "purchase_order_item" (
  "id" TEXT NOT NULL,
  "purchaseOrderId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "orderedQty" INTEGER NOT NULL,
  "receivedQty" INTEGER NOT NULL DEFAULT 0,
  "unitCost" DECIMAL(14,4) NOT NULL,
  "lineTotal" DECIMAL(14,2) NOT NULL,
  CONSTRAINT "purchase_order_item_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "purchase_order_item_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "purchase_order"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "purchase_order_item_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "purchase_order_item_qty_valid" CHECK ("orderedQty" > 0 AND "receivedQty" >= 0)
);

-- 12. Grn
CREATE TABLE "grn" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "purchaseOrderId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "grnNumber" TEXT NOT NULL,
  "notes" TEXT,
  "receivedBy" TEXT NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "grn_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "grn_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "grn_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "purchase_order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "grn_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "grn_receivedBy_fkey" FOREIGN KEY ("receivedBy") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- 13. GrnItem
CREATE TABLE "grn_item" (
  "id" TEXT NOT NULL,
  "grnId" TEXT NOT NULL,
  "purchaseOrderItemId" TEXT,
  "productId" TEXT NOT NULL,
  "batchId" TEXT,
  "receivedQty" INTEGER NOT NULL,
  "damagedQty" INTEGER NOT NULL DEFAULT 0,
  "batchNo" TEXT,
  "expiryDate" TIMESTAMP(3),
  "unitCost" DECIMAL(14,4) NOT NULL,
  CONSTRAINT "grn_item_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "grn_item_grnId_fkey" FOREIGN KEY ("grnId") REFERENCES "grn"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "grn_item_purchaseOrderItemId_fkey" FOREIGN KEY ("purchaseOrderItemId") REFERENCES "purchase_order_item"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "grn_item_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "grn_item_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "stock_batch"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "grn_item_qty_valid" CHECK ("receivedQty" >= 0 AND "damagedQty" >= 0)
);

-- 14. SupplierPayment
CREATE TABLE "supplier_payment" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "supplierId" TEXT NOT NULL,
  "purchaseOrderId" TEXT,
  "amount" DECIMAL(14,2) NOT NULL,
  "method" TEXT NOT NULL,
  "reference" TEXT,
  "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "recordedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "supplier_payment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "supplier_payment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "supplier_payment_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "supplier_payment_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "purchase_order"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "supplier_payment_recordedBy_fkey" FOREIGN KEY ("recordedBy") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "supplier_payment_amount_positive" CHECK ("amount" > 0)
);

-- 15. SalesOrder
CREATE TABLE "sales_order" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "orderNumber" TEXT NOT NULL,
  "customerName" TEXT NOT NULL,
  "customerPhone" TEXT,
  "status" "sales_order_status" NOT NULL DEFAULT 'DRAFT',
  "totalAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "totalCogs" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "notes" TEXT,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "sales_order_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sales_order_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "sales_order_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "sales_order_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- 16. SalesOrderItem
CREATE TABLE "sales_order_item" (
  "id" TEXT NOT NULL,
  "salesOrderId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "orderedQty" INTEGER NOT NULL,
  "reservedQty" INTEGER NOT NULL DEFAULT 0,
  "dispatchedQty" INTEGER NOT NULL DEFAULT 0,
  "backorderQty" INTEGER NOT NULL DEFAULT 0,
  "unitPrice" DECIMAL(14,2) NOT NULL,
  "lineTotal" DECIMAL(14,2) NOT NULL,
  "cogsAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  CONSTRAINT "sales_order_item_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sales_order_item_salesOrderId_fkey" FOREIGN KEY ("salesOrderId") REFERENCES "sales_order"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "sales_order_item_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "sales_order_item_qty_valid" CHECK ("orderedQty" > 0 AND "reservedQty" >= 0 AND "dispatchedQty" >= 0 AND "backorderQty" >= 0)
);

-- 17. Transfer
CREATE TABLE "transfer" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "transferNumber" TEXT NOT NULL,
  "fromWarehouseId" TEXT NOT NULL,
  "toWarehouseId" TEXT NOT NULL,
  "status" "transfer_status" NOT NULL DEFAULT 'REQUESTED',
  "notes" TEXT,
  "requestedBy" TEXT NOT NULL,
  "approvedBy" TEXT,
  "approvedAt" TIMESTAMP(3),
  "dispatchedAt" TIMESTAMP(3),
  "receivedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "transfer_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "transfer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "transfer_fromWarehouseId_fkey" FOREIGN KEY ("fromWarehouseId") REFERENCES "warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "transfer_toWarehouseId_fkey" FOREIGN KEY ("toWarehouseId") REFERENCES "warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "transfer_requestedBy_fkey" FOREIGN KEY ("requestedBy") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "transfer_approvedBy_fkey" FOREIGN KEY ("approvedBy") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "transfer_distinct_warehouses" CHECK ("fromWarehouseId" <> "toWarehouseId")
);

-- 18. TransferItem
CREATE TABLE "transfer_item" (
  "id" TEXT NOT NULL,
  "transferId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "requestedQty" INTEGER NOT NULL,
  "dispatchedQty" INTEGER NOT NULL DEFAULT 0,
  "receivedQty" INTEGER NOT NULL DEFAULT 0,
  "discrepancyNote" TEXT,
  CONSTRAINT "transfer_item_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "transfer_item_transferId_fkey" FOREIGN KEY ("transferId") REFERENCES "transfer"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "transfer_item_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "transfer_item_qty_valid" CHECK ("requestedQty" > 0 AND "dispatchedQty" >= 0 AND "receivedQty" >= 0)
);

-- 19. StockReturn
CREATE TABLE "stock_return" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "salesOrderId" TEXT,
  "productId" TEXT NOT NULL,
  "batchId" TEXT,
  "qty" INTEGER NOT NULL,
  "unitCost" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "disposition" "return_disposition" NOT NULL DEFAULT 'PENDING',
  "reason" TEXT NOT NULL,
  "inspectedBy" TEXT,
  "inspectedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "stock_return_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "stock_return_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "stock_return_salesOrderId_fkey" FOREIGN KEY ("salesOrderId") REFERENCES "sales_order"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "stock_return_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "stock_return_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "stock_batch"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "stock_return_inspectedBy_fkey" FOREIGN KEY ("inspectedBy") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "stock_return_qty_positive" CHECK ("qty" > 0)
);

-- 20. StockCount
CREATE TABLE "stock_count" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "systemQty" INTEGER NOT NULL,
  "countedQty" INTEGER NOT NULL,
  "varianceQty" INTEGER NOT NULL,
  "reason" TEXT,
  "status" "stock_count_status" NOT NULL DEFAULT 'DRAFT',
  "countedBy" TEXT NOT NULL,
  "approvedBy" TEXT,
  "approvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "stock_count_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "stock_count_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "stock_count_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "stock_count_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "stock_count_countedBy_fkey" FOREIGN KEY ("countedBy") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "stock_count_approvedBy_fkey" FOREIGN KEY ("approvedBy") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- Unique Constraints & Composite Indexes
CREATE UNIQUE INDEX "warehouse_organizationId_name_key" ON "warehouse"("organizationId", "name");
CREATE INDEX "warehouse_organizationId_idx" ON "warehouse"("organizationId");

CREATE UNIQUE INDEX "bin_warehouseId_code_key" ON "bin"("warehouseId", "code");
CREATE INDEX "bin_organizationId_warehouseId_idx" ON "bin"("organizationId", "warehouseId");

CREATE UNIQUE INDEX "category_organizationId_name_key" ON "category"("organizationId", "name");
CREATE INDEX "category_organizationId_idx" ON "category"("organizationId");
CREATE INDEX "category_organizationId_parentId_idx" ON "category"("organizationId", "parentId");

CREATE UNIQUE INDEX "product_organizationId_sku_key" ON "product"("organizationId", "sku");
CREATE INDEX "product_organizationId_idx" ON "product"("organizationId");
CREATE INDEX "product_organizationId_barcode_idx" ON "product"("organizationId", "barcode");
CREATE INDEX "product_organizationId_categoryId_idx" ON "product"("organizationId", "categoryId");

CREATE INDEX "stock_batch_organizationId_productId_warehouseId_idx" ON "stock_batch"("organizationId", "productId", "warehouseId");
CREATE INDEX "stock_batch_organizationId_expiryDate_idx" ON "stock_batch"("organizationId", "expiryDate");
CREATE INDEX "stock_batch_organizationId_status_idx" ON "stock_batch"("organizationId", "status");

CREATE UNIQUE INDEX "stock_balance_organizationId_productId_warehouseId_batchId_key" ON "stock_balance"("organizationId", "productId", "warehouseId", "batchId");
CREATE UNIQUE INDEX "stock_balance_null_batch_key" ON "stock_balance"("organizationId", "productId", "warehouseId") WHERE "batchId" IS NULL;
CREATE INDEX "stock_balance_organizationId_productId_idx" ON "stock_balance"("organizationId", "productId");
CREATE INDEX "stock_balance_organizationId_warehouseId_idx" ON "stock_balance"("organizationId", "warehouseId");

CREATE INDEX "stock_ledger_organizationId_createdAt_idx" ON "stock_ledger"("organizationId", "createdAt");
CREATE INDEX "stock_ledger_organizationId_productId_warehouseId_idx" ON "stock_ledger"("organizationId", "productId", "warehouseId");
CREATE INDEX "stock_ledger_organizationId_refType_refId_idx" ON "stock_ledger"("organizationId", "refType", "refId");

CREATE INDEX "cost_layer_organizationId_productId_warehouseId_receivedAt_idx" ON "cost_layer"("organizationId", "productId", "warehouseId", "receivedAt");
CREATE INDEX "cost_layer_organizationId_productId_remainingQty_idx" ON "cost_layer"("organizationId", "productId", "remainingQty");

CREATE INDEX "supplier_organizationId_idx" ON "supplier"("organizationId");
CREATE INDEX "supplier_organizationId_name_idx" ON "supplier"("organizationId", "name");

CREATE UNIQUE INDEX "purchase_order_organizationId_poNumber_key" ON "purchase_order"("organizationId", "poNumber");
CREATE INDEX "purchase_order_organizationId_status_idx" ON "purchase_order"("organizationId", "status");
CREATE INDEX "purchase_order_organizationId_supplierId_idx" ON "purchase_order"("organizationId", "supplierId");
CREATE INDEX "purchase_order_item_purchaseOrderId_idx" ON "purchase_order_item"("purchaseOrderId");
CREATE INDEX "purchase_order_item_productId_idx" ON "purchase_order_item"("productId");

CREATE UNIQUE INDEX "grn_organizationId_grnNumber_key" ON "grn"("organizationId", "grnNumber");
CREATE INDEX "grn_organizationId_purchaseOrderId_idx" ON "grn"("organizationId", "purchaseOrderId");
CREATE INDEX "grn_organizationId_warehouseId_idx" ON "grn"("organizationId", "warehouseId");
CREATE INDEX "grn_item_grnId_idx" ON "grn_item"("grnId");
CREATE INDEX "grn_item_productId_idx" ON "grn_item"("productId");

CREATE INDEX "supplier_payment_organizationId_supplierId_idx" ON "supplier_payment"("organizationId", "supplierId");
CREATE INDEX "supplier_payment_organizationId_purchaseOrderId_idx" ON "supplier_payment"("organizationId", "purchaseOrderId");

CREATE UNIQUE INDEX "sales_order_organizationId_orderNumber_key" ON "sales_order"("organizationId", "orderNumber");
CREATE INDEX "sales_order_organizationId_status_idx" ON "sales_order"("organizationId", "status");
CREATE INDEX "sales_order_organizationId_warehouseId_idx" ON "sales_order"("organizationId", "warehouseId");
CREATE INDEX "sales_order_item_salesOrderId_idx" ON "sales_order_item"("salesOrderId");
CREATE INDEX "sales_order_item_productId_idx" ON "sales_order_item"("productId");

CREATE UNIQUE INDEX "transfer_organizationId_transferNumber_key" ON "transfer"("organizationId", "transferNumber");
CREATE INDEX "transfer_organizationId_status_idx" ON "transfer"("organizationId", "status");
CREATE INDEX "transfer_organizationId_fromWarehouseId_toWarehouseId_idx" ON "transfer"("organizationId", "fromWarehouseId", "toWarehouseId");
CREATE INDEX "transfer_item_transferId_idx" ON "transfer_item"("transferId");
CREATE INDEX "transfer_item_productId_idx" ON "transfer_item"("productId");

CREATE INDEX "stock_return_organizationId_disposition_idx" ON "stock_return"("organizationId", "disposition");
CREATE INDEX "stock_return_organizationId_productId_idx" ON "stock_return"("organizationId", "productId");

CREATE INDEX "stock_count_organizationId_status_idx" ON "stock_count"("organizationId", "status");
CREATE INDEX "stock_count_organizationId_warehouseId_productId_idx" ON "stock_count"("organizationId", "warehouseId", "productId");
