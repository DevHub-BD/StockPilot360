import assert from "node:assert/strict";
import test from "node:test";
import { StockTransferStatus } from "../../../src/generated/prisma/enums";
import { calculateAdjustment } from "../../../src/services/inventory.service";
import {
  dispatchRequestHash,
  receiptRequestHash,
  transferStatusAfterAction,
  transferStatusAfterReceipt,
  validateTransferReceiptQuantities,
  type TransferItemState,
} from "../../../src/services/transfer.service";
import {
  createTransferSchema,
  transferListQuerySchema,
  transferReceiptSchema,
  updateTransferSchema,
} from "../../../src/validators/transfer.validator";
import {
  evaluatePermission,
  type RoleAssignment,
} from "../../../src/rbac/authorization";

const items: TransferItemState[] = [
  {
    id: "transfer-item-1",
    productId: "product-1",
    quantity: "10.000",
    receivedQuantity: "2.000",
  },
  {
    id: "transfer-item-2",
    productId: "product-2",
    quantity: "5.500",
    receivedQuantity: "0.000",
  },
];

test("transfer validators reject identical warehouses, duplicate products, and invalid quantities", () => {
  const transfer = {
    sourceWarehouseId: "warehouse-1",
    destinationWarehouseId: "warehouse-2",
    transferNumber: "TR-1",
    items: [{ productId: "product-1", quantity: "1.250" }],
  };
  assert.equal(createTransferSchema.safeParse(transfer).success, true);
  assert.equal(
    createTransferSchema.safeParse({
      ...transfer,
      destinationWarehouseId: "warehouse-1",
    }).success,
    false,
  );
  assert.equal(
    createTransferSchema.safeParse({
      ...transfer,
      items: [...transfer.items, { ...transfer.items[0], quantity: "2" }],
    }).success,
    false,
  );
  assert.equal(
    createTransferSchema.safeParse({
      ...transfer,
      items: [{ ...transfer.items[0], quantity: "0" }],
    }).success,
    false,
  );
  assert.equal(
    updateTransferSchema.safeParse({
      sourceWarehouseId: "warehouse-2",
      destinationWarehouseId: "warehouse-2",
    }).success,
    false,
  );
});

test("transfer receipt validation supports partial receiving and rejects foreign or excessive quantities", () => {
  const partial = validateTransferReceiptQuantities(items, [
    { transferItemId: "transfer-item-1", quantity: "3.250" },
  ]);
  assert.equal(partial.get("transfer-item-1")?.toFixed(3), "3.250");
  assert.equal(
    transferStatusAfterReceipt(items, partial),
    StockTransferStatus.DISPATCHED,
  );

  const complete = validateTransferReceiptQuantities(items, [
    { transferItemId: "transfer-item-1", quantity: "8.000" },
    { transferItemId: "transfer-item-2", quantity: "5.500" },
  ]);
  assert.equal(
    transferStatusAfterReceipt(items, complete),
    StockTransferStatus.RECEIVED,
  );
  assert.throws(
    () => validateTransferReceiptQuantities(items, [
      { transferItemId: "another-transfer-item", quantity: "1" },
    ]),
    /not belonging/,
  );
  assert.throws(
    () => validateTransferReceiptQuantities(items, [
      { transferItemId: "transfer-item-1", quantity: "8.001" },
    ]),
    /exceeds/,
  );
});

test("transfer receipt schemas validate duplicate item IDs and allow receiving all remaining stock", () => {
  assert.deepEqual(transferReceiptSchema.parse(undefined), {});
  assert.equal(
    transferReceiptSchema.safeParse({
      items: [
        { transferItemId: "item-1", quantity: "1" },
        { transferItemId: "item-1", quantity: "2" },
      ],
    }).success,
    false,
  );
  assert.deepEqual(transferListQuerySchema.parse({}), {
    page: 1,
    pageSize: 20,
    sortBy: "createdAt",
    sortOrder: "desc",
  });
});

test("transfer transitions prevent duplicate dispatch and invalid cancellation", () => {
  assert.equal(
    transferStatusAfterAction(StockTransferStatus.DRAFT, "APPROVE"),
    StockTransferStatus.APPROVED,
  );
  assert.equal(
    transferStatusAfterAction(StockTransferStatus.APPROVED, "DISPATCH"),
    StockTransferStatus.DISPATCHED,
  );
  assert.equal(
    transferStatusAfterAction(StockTransferStatus.APPROVED, "CANCEL"),
    StockTransferStatus.CANCELLED,
  );
  assert.throws(
    () => transferStatusAfterAction(StockTransferStatus.DISPATCHED, "DISPATCH"),
    /cannot be dispatched/,
  );
  assert.throws(
    () => transferStatusAfterAction(StockTransferStatus.RECEIVED, "CANCEL"),
    /cannot be cancelled/,
  );
  assert.throws(
    () => transferStatusAfterAction(StockTransferStatus.CANCELLED, "DISPATCH"),
    /cannot be dispatched/,
  );
});

test("transfer idempotency hashes bind dispatch targets and receipt payloads", () => {
  assert.equal(dispatchRequestHash("transfer-1"), dispatchRequestHash("transfer-1"));
  assert.notEqual(dispatchRequestHash("transfer-1"), dispatchRequestHash("transfer-2"));
  const first = {
    items: [
      { transferItemId: "item-1", quantity: "2" },
      { transferItemId: "item-2", quantity: "3.125" },
    ],
  };
  const reordered = { items: [...first.items].reverse() };
  assert.equal(
    receiptRequestHash("transfer-1", first),
    receiptRequestHash("transfer-1", reordered),
  );
  assert.notEqual(
    receiptRequestHash("transfer-1", first),
    receiptRequestHash("transfer-2", first),
  );
  assert.notEqual(
    receiptRequestHash("transfer-1", first),
    receiptRequestHash("transfer-1", {
      items: [{ ...first.items[0], quantity: "2.001" }, first.items[1]],
    }),
  );
});

test("dispatch stock deduction preserves reservations and rejects insufficient availability", () => {
  const adjustment = calculateAdjustment("12", "3", "DECREASE", "9");
  assert.equal(adjustment.after.toFixed(3), "3.000");
  assert.throws(
    () => calculateAdjustment("12", "3", "DECREASE", "9.001"),
    /reserved quantity/,
  );
});

test("transfer authorization uses existing keys and enforces organization membership", () => {
  const assignment: RoleAssignment = {
    userId: "user-1",
    roleCode: "OW",
    roleType: "SYSTEM",
    roleActive: true,
    roleScope: "TENANT",
    assignmentScope: "TENANT",
    organizationId: "org-1",
    membershipOrganizationId: "org-1",
    membershipStatus: "ACTIVE",
    membershipRole: "OW",
    organizationOwnerId: "user-1",
    permissionKeys: [
      "stock:read",
      "transfer:create",
      "transfer:approve",
      "transfer:receive",
    ],
  };
  assert.equal(
    evaluatePermission(assignment, "transfer:create", ["org-1"]).allowed,
    true,
  );
  assert.equal(
    evaluatePermission(assignment, "transfer:dispatch", ["org-1"]).allowed,
    false,
  );
  assert.equal(
    evaluatePermission(assignment, "transfer:receive", ["org-2"]).allowed,
    false,
  );
});
