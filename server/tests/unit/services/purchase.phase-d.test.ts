import assert from "node:assert/strict";
import test from "node:test";
import { PurchaseStatus } from "../../../src/generated/prisma/enums";
import {
  statusAfterReceipt,
  validateReceiptQuantities,
  type ReceiptItemState,
} from "../../../src/services/purchase.service";
import {
  createPurchaseSchema,
  receivePurchaseSchema,
  purchaseListQuerySchema,
} from "../../../src/validators/purchase.validator";

const items: ReceiptItemState[] = [
  {
    id: "purchase-item-1",
    productId: "product-1",
    quantity: "10.000",
    receivedQuantity: "2.000",
  },
  {
    id: "purchase-item-2",
    productId: "product-2",
    quantity: "5.500",
    receivedQuantity: "0.000",
  },
];

test("receipts allow partial quantities and transition only when every line is complete", () => {
  const partial = validateReceiptQuantities(items, [
    { purchaseItemId: "purchase-item-1", quantity: "3.250" },
  ]);
  assert.equal(partial.get("purchase-item-1")?.toFixed(3), "3.250");
  assert.equal(statusAfterReceipt(items, partial), PurchaseStatus.PARTIALLY_RECEIVED);

  const complete = validateReceiptQuantities(items, [
    { purchaseItemId: "purchase-item-1", quantity: "8.000" },
    { purchaseItemId: "purchase-item-2", quantity: "5.500" },
  ]);
  assert.equal(statusAfterReceipt(items, complete), PurchaseStatus.RECEIVED);
});

test("receipt quantities reject foreign purchase items and over-receiving", () => {
  assert.throws(
    () => validateReceiptQuantities(items, [
      { purchaseItemId: "other-purchase-item", quantity: "1" },
    ]),
    /not belonging/,
  );
  assert.throws(
    () => validateReceiptQuantities(items, [
      { purchaseItemId: "purchase-item-1", quantity: "8.001" },
    ]),
    /exceeds/,
  );
});

test("purchase and receipt validators reject duplicate products and item IDs", () => {
  const purchase = {
    supplierId: "supplier-1",
    warehouseId: "warehouse-1",
    orderNumber: "PO-1",
    items: [
      { productId: "product-1", quantity: "2", unitCost: "1.25" },
      { productId: "product-1", quantity: "3", unitCost: "1.25" },
    ],
  };
  assert.equal(createPurchaseSchema.safeParse(purchase).success, false);
  assert.equal(
    receivePurchaseSchema.safeParse({
      items: [
        { purchaseItemId: "line-1", quantity: "1" },
        { purchaseItemId: "line-1", quantity: "2" },
      ],
    }).success,
    false,
  );
});

test("purchase validator accepts the schema's full Decimal(14,2) price range", () => {
  const purchase = {
    supplierId: "supplier-1",
    warehouseId: "warehouse-1",
    orderNumber: "PO-2",
    items: [{ productId: "product-1", quantity: "1", unitCost: "999999999999.99" }],
  };
  assert.equal(createPurchaseSchema.safeParse(purchase).success, true);
  assert.equal(
    createPurchaseSchema.safeParse({
      ...purchase,
      items: [{ ...purchase.items[0], unitCost: "1000000000000" }],
    }).success,
    false,
  );
});

test("purchase list validates pagination and defaults stable sorting", () => {
  assert.deepEqual(purchaseListQuerySchema.parse({}), {
    page: 1,
    pageSize: 20,
    sortBy: "createdAt",
    sortOrder: "desc",
  });
  assert.equal(purchaseListQuerySchema.safeParse({ page: 0 }).success, false);
});
