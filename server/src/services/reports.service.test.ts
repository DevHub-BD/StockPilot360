import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildReportTotals,
  calculateLineFinancials,
  canViewReportFinancials,
  sumReportMoney,
  type ProductReportRow,
} from "./reports.service";

function product(overrides: Partial<ProductReportRow>): ProductReportRow {
  return {
    productId: "product-1",
    productName: "Product",
    sku: "SKU-1",
    unit: "pcs",
    availableQty: 0,
    reservedQty: 0,
    damagedQty: 0,
    blockedQty: 0,
    expiredQty: 0,
    receivedQty: 0,
    dispatchedQty: 0,
    fifoValue: 0,
    wacValue: 0,
    revenue: 0,
    cogs: 0,
    grossProfit: 0,
    ...overrides,
  };
}

describe("reports service", () => {
  it("rounds line revenue and COGS before deriving gross profit", () => {
    const line = calculateLineFinancials(199.995, 100.004);
    assert.equal(line.revenue, 200);
    assert.equal(line.cogs, 100);
    assert.equal(line.grossProfit, 100);
  });

  it("restricts financial report values to Owner and Finance Officer", () => {
    assert.equal(canViewReportFinancials("OWNER"), true);
    assert.equal(canViewReportFinancials("FINANCE_OFFICER"), true);
    assert.equal(canViewReportFinancials("VIEWER"), false);
    assert.equal(canViewReportFinancials("INVENTORY_MANAGER"), false);
  });

  it("sums rounded report lines and hides restricted totals", () => {
    const rows = [
      product({
        productId: "p1",
        availableQty: 10,
        receivedQty: 5,
        dispatchedQty: 2,
        fifoValue: 100.1,
        wacValue: 101.2,
        revenue: 50.25,
        cogs: 30.1,
        grossProfit: 20.15,
      }),
      product({
        productId: "p2",
        availableQty: 4,
        receivedQty: 3,
        dispatchedQty: 1,
        fifoValue: 50.2,
        wacValue: 51.3,
        revenue: 25.15,
        cogs: 15.05,
        grossProfit: 10.1,
      }),
    ];

    assert.equal(sumReportMoney([rows[0]!.revenue!, rows[1]!.revenue!]), 75.4);
    assert.deepEqual(buildReportTotals(rows, true), {
      availableQty: 14,
      receivedQty: 8,
      dispatchedQty: 3,
      fifoValue: 150.3,
      wacValue: 152.5,
      revenue: 75.4,
      cogs: 45.15,
      grossProfit: 30.25,
    });
    assert.deepEqual(buildReportTotals(rows, false), {
      availableQty: 14,
      receivedQty: 8,
      dispatchedQty: 3,
      fifoValue: null,
      wacValue: null,
      revenue: null,
      cogs: null,
      grossProfit: null,
    });
  });
});
