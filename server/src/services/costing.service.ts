export function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round4(value: number) {
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

export interface CostLayerInput {
  id: string;
  remainingQty: number;
  unitCost: number;
  eligible?: boolean;
}

export interface FifoConsumptionResult {
  cogs: number;
  shortfallQty: number;
  consumed: Array<{ layerId: string; qty: number; unitCost: number; lineCost: number }>;
  remainingLayers: CostLayerInput[];
}

/**
 * Reorder formula (DECISIONS.md D-12):
 * max(0, Maximum Stock - Available Stock - Pending PO qty)
 * Reserved stock is NOT subtracted again.
 */
export function computeReorderSuggestion(
  maxStock: number,
  availableQty: number,
  pendingPoQty: number,
) {
  return Math.max(0, maxStock - availableQty - pendingPoQty);
}

/**
 * Weighted Average Cost (WAC) formula after a receipt:
 * (previous_qty * previous_avg + new_qty * new_cost) / (previous_qty + new_qty)
 * Stored to 4 decimal places internally.
 */
export function computeWacUnitCost(
  previousQty: number,
  previousAvg: number,
  newQty: number,
  newCost: number,
) {
  const totalQty = previousQty + newQty;
  if (totalQty <= 0) return 0;
  return round4((previousQty * previousAvg + newQty * newCost) / totalQty);
}

/**
 * FIFO COGS: consume oldest eligible cost layers first.
 * Partial layer consumption is allowed. Ineligible (expired/blocked/damaged) layers are skipped.
 */
export function computeFifoCogs(
  layers: readonly CostLayerInput[],
  qtyToIssue: number,
): FifoConsumptionResult {
  let remainingToIssue = qtyToIssue;
  let cogsRaw = 0;
  const consumed: FifoConsumptionResult["consumed"] = [];
  const remainingLayers: CostLayerInput[] = layers.map((layer) => ({ ...layer }));

  for (const layer of remainingLayers) {
    if (remainingToIssue <= 0) break;
    if (layer.eligible === false || layer.remainingQty <= 0) continue;

    const take = Math.min(remainingToIssue, layer.remainingQty);
    const lineCost = round2(take * layer.unitCost);
    layer.remainingQty -= take;
    cogsRaw += lineCost;
    remainingToIssue -= take;
    consumed.push({ layerId: layer.id, qty: take, unitCost: layer.unitCost, lineCost });
  }

  return {
    cogs: round2(cogsRaw),
    shortfallQty: Math.max(0, remainingToIssue),
    consumed,
    remainingLayers,
  };
}

/**
 * WAC COGS for issued quantity.
 */
export function computeWacCogs(avgUnitCost: number, qtyToIssue: number) {
  return round2(avgUnitCost * qtyToIssue);
}

/**
 * Gross profit: Sale value - COGS for the same issued quantities.
 */
export function computeGrossProfit(saleValue: number, cogs: number) {
  return round2(saleValue - cogs);
}
