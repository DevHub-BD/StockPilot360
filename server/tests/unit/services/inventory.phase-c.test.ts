import assert from "node:assert/strict";
import test from "node:test";
import type { Request, Response } from "express";
import { z } from "zod";
import {
  adjustmentRequestHash,
  availableQuantity,
  calculateAdjustment,
  stockStatus,
} from "../../../src/services/inventory.service";
import {
  inventoryListQuerySchema,
  inventoryMovementQuerySchema,
  stockAdjustmentSchema,
} from "../../../src/validators/inventory.validator";
import {
  evaluatePermission,
  type RoleAssignment,
} from "../../../src/rbac/authorization";
import { validateQuery } from "../../../src/middleware/validate";

test("available quantity and stock statuses use reserved stock and product reorder level", () => {
  assert.equal(availableQuantity("12.500", "2.250").toFixed(3), "10.250");
  assert.equal(stockStatus("2", "2", "5"), "OUT_OF_STOCK");
  assert.equal(stockStatus("8", "3", "5"), "LOW_STOCK");
  assert.equal(stockStatus("8", "2", "5"), "IN_STOCK");
});

test("increase, decrease, and set adjustments preserve exact decimal quantities", () => {
  const increased = calculateAdjustment("10.125", "2.000", "INCREASE", "1.250");
  assert.equal(increased.before.toFixed(3), "10.125");
  assert.equal(increased.after.toFixed(3), "11.375");
  assert.equal(increased.delta.toFixed(3), "1.250");

  const decreased = calculateAdjustment("10", "2", "DECREASE", "3.5");
  assert.equal(decreased.after.toFixed(3), "6.500");
  assert.equal(decreased.delta.toFixed(3), "-3.500");

  const set = calculateAdjustment("10", "0", "SET", "0");
  assert.equal(set.after.toFixed(3), "0.000");
  assert.equal(set.delta.toFixed(3), "-10.000");
});

test("adjustments reject zero deltas, negative stock, and stock below reservations", () => {
  assert.throws(
    () => calculateAdjustment("10", "0", "INCREASE", "0"),
    /must be positive/,
  );
  assert.throws(
    () => calculateAdjustment("2", "0", "DECREASE", "3"),
    /inventory negative/,
  );
  assert.throws(
    () => calculateAdjustment("5", "4", "SET", "3"),
    /reserved quantity/,
  );
});

test("stock adjustment validation requires positive quantities and a reason", () => {
  const valid = {
    productId: "product-1",
    warehouseId: "warehouse-1",
    operation: "SET",
    quantity: "0",
    reason: "Cycle count",
  };
  assert.equal(stockAdjustmentSchema.safeParse(valid).success, true);
  assert.equal(
    stockAdjustmentSchema.safeParse({ ...valid, operation: "DECREASE" }).success,
    false,
  );
  assert.equal(
    stockAdjustmentSchema.safeParse({ ...valid, reason: " " }).success,
    false,
  );
  assert.equal(
    stockAdjustmentSchema.safeParse({ ...valid, quantity: "1.2345" }).success,
    false,
  );
  assert.equal(
    stockAdjustmentSchema.safeParse({ ...valid, organizationId: "other-org" }).success,
    false,
  );
});

test("query validation replaces Express's getter-only query property with parsed values", () => {
  const request = Object.create({
    get query() {
      return { page: "3" };
    },
  }) as Request;
  const response = {} as Response;
  let nextCalled = false;
  validateQuery(z.object({ page: z.coerce.number().default(1) }))(
    request,
    response,
    () => {
      nextCalled = true;
    },
  );
  assert.equal(nextCalled, true);
  assert.equal((request.query as unknown as { page: number }).page, 3);
});

test("inventory filters validate pagination and movement date ranges", () => {
  assert.deepEqual(inventoryListQuerySchema.parse({}), {
    page: 1,
    pageSize: 20,
    sortBy: "updatedAt",
    sortOrder: "desc",
  });
  assert.equal(inventoryListQuerySchema.safeParse({ page: 0 }).success, false);
  assert.equal(
    inventoryMovementQuerySchema.safeParse({
      from: "2026-12-02T00:00:00.000Z",
      to: "2026-12-01T00:00:00.000Z",
    }).success,
    false,
  );
});

test("idempotency request hash is stable and binds all adjustment fields", () => {
  const input = {
    productId: "product-1",
    warehouseId: "warehouse-1",
    operation: "INCREASE" as const,
    quantity: "2.500",
    reason: "Count correction",
  };
  assert.equal(adjustmentRequestHash(input), adjustmentRequestHash({ ...input }));
  assert.notEqual(
    adjustmentRequestHash(input),
    adjustmentRequestHash({ ...input, reason: "Different reason" }),
  );
});

test("inventory access requires stock permissions and an active matching membership", () => {
  const assignment: RoleAssignment = {
    userId: "user-1",
    roleCode: "IM",
    roleType: "SYSTEM",
    roleActive: true,
    roleScope: "TENANT",
    assignmentScope: "TENANT",
    organizationId: "org-1",
    membershipOrganizationId: "org-1",
    membershipStatus: "ACTIVE",
    membershipRole: "IM",
    organizationOwnerId: "owner-1",
    permissionKeys: ["stock:read", "stock:adjust"],
  };
  assert.equal(
    evaluatePermission(assignment, "stock:read", ["org-1"]).allowed,
    true,
  );
  assert.equal(
    evaluatePermission(assignment, "stock:adjust", ["org-2"]).allowed,
    false,
  );
  assert.equal(
    evaluatePermission(
      { ...assignment, membershipStatus: "INACTIVE" },
      "stock:read",
      ["org-1"],
    ).allowed,
    false,
  );
  assert.equal(
    evaluatePermission(
      { ...assignment, permissionKeys: ["stock:read"] },
      "stock:adjust",
      ["org-1"],
    ).allowed,
    false,
  );
});
