import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeFifoCogs,
  computeGrossProfit,
  computeReorderSuggestion,
  computeWacCogs,
  computeWacUnitCost,
} from "../services/costing.service";

describe("costing & reorder engine", () => {
  it("matches hand calculation: 100 @ ৳100 + 100 @ ৳120, sell 150 -> FIFO ৳16,000, WAC ৳16,500", () => {
    const layers = [
      { id: "layer-1", remainingQty: 100, unitCost: 100, eligible: true },
      { id: "layer-2", remainingQty: 100, unitCost: 120, eligible: true },
    ];

    const fifo = computeFifoCogs(layers, 150);
    assert.equal(fifo.cogs, 16000);
    assert.equal(fifo.shortfallQty, 0);
    assert.equal(fifo.remainingLayers[0]?.remainingQty, 0);
    assert.equal(fifo.remainingLayers[1]?.remainingQty, 50);

    const wacUnitCost = computeWacUnitCost(100, 100, 100, 120);
    assert.equal(wacUnitCost, 110);
    const wacCogs = computeWacCogs(wacUnitCost, 150);
    assert.equal(wacCogs, 16500);
  });

  it("skips expired or blocked cost layers during FIFO consumption", () => {
    const layers = [
      { id: "expired-1", remainingQty: 50, unitCost: 80, eligible: false },
      { id: "good-1", remainingQty: 100, unitCost: 100, eligible: true },
    ];

    const fifo = computeFifoCogs(layers, 60);
    assert.equal(fifo.cogs, 6000);
    assert.equal(fifo.remainingLayers[0]?.remainingQty, 50);
    assert.equal(fifo.remainingLayers[1]?.remainingQty, 40);
  });

  it("computes reorder suggestion as max(0, Max - Available - Pending PO)", () => {
    assert.equal(computeReorderSuggestion(100, 30, 20), 50);
    assert.equal(computeReorderSuggestion(100, 80, 30), 0);
    assert.equal(computeReorderSuggestion(50, 0, 0), 50);
  });

  it("computes gross profit rounded to 2 decimal places", () => {
    assert.equal(computeGrossProfit(22500, 16000), 6500);
    assert.equal(computeGrossProfit(199.995, 100.004), 99.99);
  });
});
