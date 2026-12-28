-- CreateEnum
CREATE TYPE "membership_status" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "entity_status" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "stock_movement_type" AS ENUM ('PURCHASE_RECEIPT', 'SALE_FULFILMENT', 'TRANSFER_OUT', 'TRANSFER_IN', 'ADJUSTMENT', 'CANCELLATION');

-- CreateEnum
CREATE TYPE "purchase_status" AS ENUM ('DRAFT', 'CONFIRMED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "sale_status" AS ENUM ('DRAFT', 'CONFIRMED', 'FULFILLED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "stock_transfer_status" AS ENUM ('DRAFT', 'APPROVED', 'DISPATCHED', 'RECEIVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "idempotency_status" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'FAILED');

-- DropIndex
DROP INDEX "user_role_user_id_key";

-- DropIndex
DROP INDEX "organization_membership_organizationId_idx";

-- DropIndex
DROP INDEX "organization_membership_userId_key";

-- AlterTable
ALTER TABLE "organization_membership" ADD COLUMN     "status" "membership_status" NOT NULL DEFAULT 'ACTIVE';

-- CreateTable
CREATE TABLE "category" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT NOT NULL,
    "parent_id" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" "entity_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT NOT NULL,
    "category_id" TEXT,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "cost_price" DECIMAL(14,2) NOT NULL,
    "selling_price" DECIMAL(14,2) NOT NULL,
    "reorder_level" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "status" "entity_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warehouse" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "status" "entity_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "warehouse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "warehouse_id" TEXT NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "reserved_quantity" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inventory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_movement" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT NOT NULL,
    "inventory_id" TEXT,
    "product_id" TEXT NOT NULL,
    "warehouse_id" TEXT NOT NULL,
    "type" "stock_movement_type" NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "quantity_before" DECIMAL(14,3) NOT NULL,
    "quantity_after" DECIMAL(14,3) NOT NULL,
    "reference_type" TEXT,
    "reference_id" TEXT,
    "performed_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_movement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "status" "entity_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "status" "entity_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT NOT NULL,
    "supplier_id" TEXT NOT NULL,
    "warehouse_id" TEXT NOT NULL,
    "order_number" TEXT NOT NULL,
    "status" "purchase_status" NOT NULL DEFAULT 'DRAFT',
    "subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "tax_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "confirmed_at" TIMESTAMP(3),
    "received_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "purchase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_item" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT NOT NULL,
    "purchase_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "received_quantity" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "unit_cost" DECIMAL(14,2) NOT NULL,
    "line_total" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "purchase_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_receipt" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT NOT NULL,
    "purchase_id" TEXT NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_receipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_receipt_item" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT NOT NULL,
    "purchase_id" TEXT NOT NULL,
    "receipt_id" TEXT NOT NULL,
    "purchase_item_id" TEXT NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,

    CONSTRAINT "purchase_receipt_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sale" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT NOT NULL,
    "customer_id" TEXT,
    "warehouse_id" TEXT NOT NULL,
    "sale_number" TEXT NOT NULL,
    "status" "sale_status" NOT NULL DEFAULT 'DRAFT',
    "subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "tax_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "confirmed_at" TIMESTAMP(3),
    "fulfilled_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sale_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sale_item" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT NOT NULL,
    "sale_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "fulfilled_quantity" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "unit_price" DECIMAL(14,2) NOT NULL,
    "line_total" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "sale_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_transfer" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT NOT NULL,
    "source_warehouse_id" TEXT NOT NULL,
    "destination_warehouse_id" TEXT NOT NULL,
    "transfer_number" TEXT NOT NULL,
    "status" "stock_transfer_status" NOT NULL DEFAULT 'DRAFT',
    "approved_at" TIMESTAMP(3),
    "dispatched_at" TIMESTAMP(3),
    "received_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_transfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_transfer_item" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT NOT NULL,
    "transfer_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "received_quantity" DECIMAL(14,3) NOT NULL DEFAULT 0,

    CONSTRAINT "stock_transfer_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_record" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "status" "idempotency_status" NOT NULL DEFAULT 'IN_PROGRESS',
    "response" JSONB,
    "error" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "idempotency_record_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "category_organisation_id_status_idx" ON "category"("organisation_id", "status");

-- CreateIndex
CREATE INDEX "category_organisation_id_parent_id_idx" ON "category"("organisation_id", "parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "category_organisation_id_id_key" ON "category"("organisation_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "category_organisation_id_name_key" ON "category"("organisation_id", "name");

-- CreateIndex
CREATE INDEX "product_organisation_id_status_idx" ON "product"("organisation_id", "status");

-- CreateIndex
CREATE INDEX "product_organisation_id_category_id_idx" ON "product"("organisation_id", "category_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_organisation_id_id_key" ON "product"("organisation_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "product_organisation_id_sku_key" ON "product"("organisation_id", "sku");

-- CreateIndex
CREATE INDEX "warehouse_organisation_id_status_idx" ON "warehouse"("organisation_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "warehouse_organisation_id_id_key" ON "warehouse"("organisation_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "warehouse_organisation_id_code_key" ON "warehouse"("organisation_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "warehouse_organisation_id_name_key" ON "warehouse"("organisation_id", "name");

-- CreateIndex
CREATE INDEX "inventory_organisation_id_warehouse_id_idx" ON "inventory"("organisation_id", "warehouse_id");

-- CreateIndex
CREATE INDEX "inventory_organisation_id_product_id_idx" ON "inventory"("organisation_id", "product_id");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_organisation_id_id_key" ON "inventory"("organisation_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_organisation_id_product_id_warehouse_id_key" ON "inventory"("organisation_id", "product_id", "warehouse_id");

-- CreateIndex
CREATE INDEX "stock_movement_organisation_id_warehouse_id_created_at_idx" ON "stock_movement"("organisation_id", "warehouse_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_movement_organisation_id_product_id_created_at_idx" ON "stock_movement"("organisation_id", "product_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_movement_organisation_id_reference_type_reference_id_idx" ON "stock_movement"("organisation_id", "reference_type", "reference_id");

-- CreateIndex
CREATE INDEX "supplier_organisation_id_status_idx" ON "supplier"("organisation_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_organisation_id_id_key" ON "supplier"("organisation_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_organisation_id_name_key" ON "supplier"("organisation_id", "name");

-- CreateIndex
CREATE INDEX "customer_organisation_id_status_idx" ON "customer"("organisation_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "customer_organisation_id_id_key" ON "customer"("organisation_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_organisation_id_code_key" ON "customer"("organisation_id", "code");

-- CreateIndex
CREATE INDEX "purchase_organisation_id_status_created_at_idx" ON "purchase"("organisation_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "purchase_organisation_id_supplier_id_idx" ON "purchase"("organisation_id", "supplier_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_organisation_id_id_key" ON "purchase"("organisation_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_organisation_id_order_number_key" ON "purchase"("organisation_id", "order_number");

-- CreateIndex
CREATE INDEX "purchase_item_organisation_id_product_id_idx" ON "purchase_item"("organisation_id", "product_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_item_organisation_id_id_key" ON "purchase_item"("organisation_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_item_organisation_id_purchase_id_id_key" ON "purchase_item"("organisation_id", "purchase_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_item_organisation_id_purchase_id_product_id_key" ON "purchase_item"("organisation_id", "purchase_id", "product_id");

-- CreateIndex
CREATE INDEX "purchase_receipt_organisation_id_purchase_id_idx" ON "purchase_receipt"("organisation_id", "purchase_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_receipt_organisation_id_id_key" ON "purchase_receipt"("organisation_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_receipt_organisation_id_purchase_id_id_key" ON "purchase_receipt"("organisation_id", "purchase_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_receipt_item_organisation_id_id_key" ON "purchase_receipt_item"("organisation_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_receipt_item_organisation_id_receipt_id_purchase_i_key" ON "purchase_receipt_item"("organisation_id", "receipt_id", "purchase_item_id");

-- CreateIndex
CREATE INDEX "sale_organisation_id_status_created_at_idx" ON "sale"("organisation_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "sale_organisation_id_customer_id_idx" ON "sale"("organisation_id", "customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "sale_organisation_id_id_key" ON "sale"("organisation_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "sale_organisation_id_sale_number_key" ON "sale"("organisation_id", "sale_number");

-- CreateIndex
CREATE INDEX "sale_item_organisation_id_product_id_idx" ON "sale_item"("organisation_id", "product_id");

-- CreateIndex
CREATE UNIQUE INDEX "sale_item_organisation_id_id_key" ON "sale_item"("organisation_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "sale_item_organisation_id_sale_id_product_id_key" ON "sale_item"("organisation_id", "sale_id", "product_id");

-- CreateIndex
CREATE INDEX "stock_transfer_organisation_id_status_created_at_idx" ON "stock_transfer"("organisation_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "stock_transfer_organisation_id_source_warehouse_id_idx" ON "stock_transfer"("organisation_id", "source_warehouse_id");

-- CreateIndex
CREATE INDEX "stock_transfer_organisation_id_destination_warehouse_id_idx" ON "stock_transfer"("organisation_id", "destination_warehouse_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfer_organisation_id_id_key" ON "stock_transfer"("organisation_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfer_organisation_id_transfer_number_key" ON "stock_transfer"("organisation_id", "transfer_number");

-- CreateIndex
CREATE INDEX "stock_transfer_item_organisation_id_product_id_idx" ON "stock_transfer_item"("organisation_id", "product_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfer_item_organisation_id_id_key" ON "stock_transfer_item"("organisation_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfer_item_organisation_id_transfer_id_product_id_key" ON "stock_transfer_item"("organisation_id", "transfer_id", "product_id");

-- CreateIndex
CREATE INDEX "idempotency_record_organisation_id_entity_type_entity_id_idx" ON "idempotency_record"("organisation_id", "entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "idempotency_record_organisation_id_status_idx" ON "idempotency_record"("organisation_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_record_organisation_id_operation_key_key" ON "idempotency_record"("organisation_id", "operation", "key");

-- CreateIndex
CREATE UNIQUE INDEX "user_role_organisation_id_user_id_key" ON "user_role"("organisation_id", "user_id");

-- CreateIndex
CREATE INDEX "organization_membership_organizationId_status_idx" ON "organization_membership"("organizationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "organization_membership_organizationId_id_key" ON "organization_membership"("organizationId", "id");

-- AddForeignKey
ALTER TABLE "category" ADD CONSTRAINT "category_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "category" ADD CONSTRAINT "category_organisation_id_parent_id_fkey" FOREIGN KEY ("organisation_id", "parent_id") REFERENCES "category"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product" ADD CONSTRAINT "product_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product" ADD CONSTRAINT "product_organisation_id_category_id_fkey" FOREIGN KEY ("organisation_id", "category_id") REFERENCES "category"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouse" ADD CONSTRAINT "warehouse_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_organisation_id_product_id_fkey" FOREIGN KEY ("organisation_id", "product_id") REFERENCES "product"("organisation_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_organisation_id_warehouse_id_fkey" FOREIGN KEY ("organisation_id", "warehouse_id") REFERENCES "warehouse"("organisation_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_organisation_id_inventory_id_fkey" FOREIGN KEY ("organisation_id", "inventory_id") REFERENCES "inventory"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_organisation_id_product_id_fkey" FOREIGN KEY ("organisation_id", "product_id") REFERENCES "product"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_organisation_id_warehouse_id_fkey" FOREIGN KEY ("organisation_id", "warehouse_id") REFERENCES "warehouse"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_performed_by_id_fkey" FOREIGN KEY ("performed_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier" ADD CONSTRAINT "supplier_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer" ADD CONSTRAINT "customer_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_organisation_id_supplier_id_fkey" FOREIGN KEY ("organisation_id", "supplier_id") REFERENCES "supplier"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_organisation_id_warehouse_id_fkey" FOREIGN KEY ("organisation_id", "warehouse_id") REFERENCES "warehouse"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_item" ADD CONSTRAINT "purchase_item_organisation_id_purchase_id_fkey" FOREIGN KEY ("organisation_id", "purchase_id") REFERENCES "purchase"("organisation_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_item" ADD CONSTRAINT "purchase_item_organisation_id_product_id_fkey" FOREIGN KEY ("organisation_id", "product_id") REFERENCES "product"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_receipt" ADD CONSTRAINT "purchase_receipt_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_receipt" ADD CONSTRAINT "purchase_receipt_organisation_id_purchase_id_fkey" FOREIGN KEY ("organisation_id", "purchase_id") REFERENCES "purchase"("organisation_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_receipt_item" ADD CONSTRAINT "purchase_receipt_item_organisation_id_purchase_id_receipt__fkey" FOREIGN KEY ("organisation_id", "purchase_id", "receipt_id") REFERENCES "purchase_receipt"("organisation_id", "purchase_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_receipt_item" ADD CONSTRAINT "purchase_receipt_item_organisation_id_purchase_id_purchase_fkey" FOREIGN KEY ("organisation_id", "purchase_id", "purchase_item_id") REFERENCES "purchase_item"("organisation_id", "purchase_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale" ADD CONSTRAINT "sale_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale" ADD CONSTRAINT "sale_organisation_id_customer_id_fkey" FOREIGN KEY ("organisation_id", "customer_id") REFERENCES "customer"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale" ADD CONSTRAINT "sale_organisation_id_warehouse_id_fkey" FOREIGN KEY ("organisation_id", "warehouse_id") REFERENCES "warehouse"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_item" ADD CONSTRAINT "sale_item_organisation_id_sale_id_fkey" FOREIGN KEY ("organisation_id", "sale_id") REFERENCES "sale"("organisation_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_item" ADD CONSTRAINT "sale_item_organisation_id_product_id_fkey" FOREIGN KEY ("organisation_id", "product_id") REFERENCES "product"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer" ADD CONSTRAINT "stock_transfer_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer" ADD CONSTRAINT "stock_transfer_organisation_id_source_warehouse_id_fkey" FOREIGN KEY ("organisation_id", "source_warehouse_id") REFERENCES "warehouse"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer" ADD CONSTRAINT "stock_transfer_organisation_id_destination_warehouse_id_fkey" FOREIGN KEY ("organisation_id", "destination_warehouse_id") REFERENCES "warehouse"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_item" ADD CONSTRAINT "stock_transfer_item_organisation_id_transfer_id_fkey" FOREIGN KEY ("organisation_id", "transfer_id") REFERENCES "stock_transfer"("organisation_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_item" ADD CONSTRAINT "stock_transfer_item_organisation_id_product_id_fkey" FOREIGN KEY ("organisation_id", "product_id") REFERENCES "product"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idempotency_record" ADD CONSTRAINT "idempotency_record_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Preserve the single platform-role assignment after allowing multiple tenant roles.
CREATE UNIQUE INDEX "user_role_platform_user_id_key"
ON "user_role"("user_id")
WHERE "organisation_id" IS NULL;

-- Keep quantities and stock state valid at the database boundary.
ALTER TABLE "product"
ADD CONSTRAINT "product_nonnegative_prices_and_reorder_level_check"
CHECK ("cost_price" >= 0 AND "selling_price" >= 0 AND "reorder_level" >= 0);

ALTER TABLE "inventory"
ADD CONSTRAINT "inventory_nonnegative_and_reserved_check"
CHECK ("quantity" >= 0 AND "reserved_quantity" >= 0 AND "reserved_quantity" <= "quantity");

ALTER TABLE "stock_movement"
ADD CONSTRAINT "stock_movement_consistent_quantities_check"
CHECK (
  "quantity_before" >= 0
  AND "quantity_after" >= 0
  AND "quantity_after" = "quantity_before" + "quantity"
);

ALTER TABLE "purchase_item"
ADD CONSTRAINT "purchase_item_valid_quantities_and_cost_check"
CHECK ("quantity" > 0 AND "received_quantity" >= 0 AND "received_quantity" <= "quantity" AND "unit_cost" >= 0 AND "line_total" >= 0);

ALTER TABLE "purchase_receipt_item"
ADD CONSTRAINT "purchase_receipt_item_positive_quantity_check"
CHECK ("quantity" > 0);

ALTER TABLE "sale_item"
ADD CONSTRAINT "sale_item_valid_quantities_and_price_check"
CHECK ("quantity" > 0 AND "fulfilled_quantity" >= 0 AND "fulfilled_quantity" <= "quantity" AND "unit_price" >= 0 AND "line_total" >= 0);

ALTER TABLE "stock_transfer"
ADD CONSTRAINT "stock_transfer_distinct_warehouses_check"
CHECK ("source_warehouse_id" <> "destination_warehouse_id");

ALTER TABLE "stock_transfer_item"
ADD CONSTRAINT "stock_transfer_item_valid_quantities_check"
CHECK ("quantity" > 0 AND "received_quantity" >= 0 AND "received_quantity" <= "quantity");

ALTER TABLE "idempotency_record"
ADD CONSTRAINT "idempotency_record_required_fields_check"
CHECK (length("operation") > 0 AND length("key") > 0 AND length("request_hash") > 0);
