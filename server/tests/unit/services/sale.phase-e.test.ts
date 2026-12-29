import assert from "node:assert/strict";
import test from "node:test";
import { SaleStatus } from "../../../src/generated/prisma/enums";
import { calculateAdjustment } from "../../../src/services/inventory.service";
import {
  fulfillmentRequestHash,
  saleStatusAfterAction,
} from "../../../src/services/sale.service";
import {
  createSaleSchema,
  fulfillSaleSchema,
  saleListQuerySchema,
  updateSaleItemSchema,
} from "../../../src/validators/sale.validator";
import {
  evaluatePermission,
  type RoleAssignment,
} from "../../../src/rbac/authorization";

test("sales validators enforce unique lines, positive quantities and valid prices", () => {
  const input = {
    customerId: null,
    warehouseId: "warehouse-1",
    saleNumber: "SO-1",
    items: [
      { productId: "product-1", quantity: "1.250", unitPrice: "12.50" },
    ],
  };
  assert.equal(createSaleSchema.safeParse(input).success, true);
  assert.equal(
    createSaleSchema.safeParse({
      ...input,
      items: [...input.items, { ...input.items[0], quantity: "2" }],
    }).success,
    false,
  );
  assert.equal(
    createSaleSchema.safeParse({
      ...input,
      items: [{ ...input.items[0], quantity: "0" }],
    }).success,
    false,
  );
  assert.equal(updateSaleItemSchema.safeParse({ unitPrice: "-1" }).success, false);
});

test("sales list validation supplies pagination defaults and checks date ranges", () => {
  assert.deepEqual(saleListQuerySchema.parse({}), {
    page: 1,
    pageSize: 20,
    sortBy: "createdAt",
    sortOrder: "desc",
  });
  assert.equal(saleListQuerySchema.safeParse({ pageSize: 101 }).success, false);
  assert.equal(
    saleListQuerySchema.safeParse({
      from: "2026-12-03T00:00:00.000Z",
      to: "2026-12-02T00:00:00.000Z",
    }).success,
    false,
  );
  assert.deepEqual(fulfillSaleSchema.parse(undefined), {});
  assert.equal(fulfillSaleSchema.safeParse({ note: "not supported" }).success, false);
});

test("sales status transitions allow only draft confirmation, confirmed fulfillment and valid cancellation", () => {
  assert.equal(
    saleStatusAfterAction(SaleStatus.DRAFT, "CONFIRM"),
    SaleStatus.CONFIRMED,
  );
  assert.equal(
    saleStatusAfterAction(SaleStatus.CONFIRMED, "FULFILL"),
    SaleStatus.FULFILLED,
  );
  assert.equal(
    saleStatusAfterAction(SaleStatus.DRAFT, "CANCEL"),
    SaleStatus.CANCELLED,
  );
  assert.equal(
    saleStatusAfterAction(SaleStatus.CONFIRMED, "CANCEL"),
    SaleStatus.CANCELLED,
  );
  assert.throws(
    () => saleStatusAfterAction(SaleStatus.FULFILLED, "CANCEL"),
    /cannot be cancelled/,
  );
  assert.throws(
    () => saleStatusAfterAction(SaleStatus.CANCELLED, "FULFILL"),
    /cannot be fulfilled/,
  );
});

test("fulfillment idempotency hash binds the target sale", () => {
  assert.equal(fulfillmentRequestHash("sale-1"), fulfillmentRequestHash("sale-1"));
  assert.notEqual(fulfillmentRequestHash("sale-1"), fulfillmentRequestHash("sale-2"));
});

test("stock fulfillment cannot consume reserved units or oversell", () => {
  const available = calculateAdjustment("12", "3", "DECREASE", "9");
  assert.equal(available.after.toFixed(3), "3.000");
  assert.throws(
    () => calculateAdjustment("12", "3", "DECREASE", "9.001"),
    /reserved quantity/,
  );
});

test("sales permissions require matching active organization membership", () => {
  const assignment: RoleAssignment = {
    userId: "user-1",
    roleCode: "SM",
    roleType: "SYSTEM",
    roleActive: true,
    roleScope: "TENANT",
    assignmentScope: "TENANT",
    organizationId: "org-1",
    membershipOrganizationId: "org-1",
    membershipStatus: "ACTIVE",
    membershipRole: "SM",
    organizationOwnerId: "owner-1",
    permissionKeys: ["sales_order:read", "sales_order:create", "sales_order:update"],
  };
  assert.equal(
    evaluatePermission(assignment, "sales_order:update", ["org-1"]).allowed,
    true,
  );
  assert.equal(
    evaluatePermission(assignment, "sales_order:update", ["org-2"]).allowed,
    false,
  );
  assert.equal(
    evaluatePermission(
      { ...assignment, membershipStatus: "INACTIVE" },
      "sales_order:read",
      ["org-1"],
    ).allowed,
    false,
  );
});
