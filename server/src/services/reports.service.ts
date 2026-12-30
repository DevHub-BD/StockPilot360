import { computeGrossProfit, round2 } from "./costing.service";

export const REPORT_CURRENCY = "BDT";

export interface ProductReportRow {
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  availableQty: number;
  reservedQty: number;
  damagedQty: number;
  blockedQty: number;
  expiredQty: number;
  receivedQty: number;
  dispatchedQty: number;
  fifoValue: number | null;
  wacValue: number | null;
  revenue: number | null;
  cogs: number | null;
  grossProfit: number | null;
}

export interface WarehouseReportRow {
  warehouseId: string;
  warehouseName: string;
  code: string | null;
  availableQty: number;
  reservedQty: number;
  damagedQty: number;
  blockedQty: number;
  expiredQty: number;
  receivedQty: number;
  dispatchedQty: number;
  fifoValue: number | null;
  wacValue: number | null;
  revenue: number | null;
  cogs: number | null;
  grossProfit: number | null;
}

export interface ReportTotals {
  availableQty: number;
  receivedQty: number;
  dispatchedQty: number;
  fifoValue: number | null;
  wacValue: number | null;
  revenue: number | null;
  cogs: number | null;
  grossProfit: number | null;
}

export function canViewReportFinancials(role: string | undefined) {
  return role === "OWNER" || role === "FINANCE_OFFICER";
}

export function calculateLineFinancials(revenueRaw: number, cogsRaw: number) {
  const revenue = round2(revenueRaw);
  const cogs = round2(cogsRaw);
  return {
    revenue,
    cogs,
    grossProfit: computeGrossProfit(revenue, cogs),
  };
}

export function sumReportMoney(values: readonly number[]) {
  return round2(values.reduce((total, value) => total + value, 0));
}

export function buildReportTotals(
  products: readonly ProductReportRow[],
  canViewFinancials: boolean,
): ReportTotals {
  const availableQty = products.reduce((total, product) => total + product.availableQty, 0);
  const receivedQty = products.reduce((total, product) => total + product.receivedQty, 0);
  const dispatchedQty = products.reduce((total, product) => total + product.dispatchedQty, 0);

  if (!canViewFinancials) {
    return {
      availableQty,
      receivedQty,
      dispatchedQty,
      fifoValue: null,
      wacValue: null,
      revenue: null,
      cogs: null,
      grossProfit: null,
    };
  }

  return {
    availableQty,
    receivedQty,
    dispatchedQty,
    fifoValue: sumReportMoney(products.map((product) => product.fifoValue ?? 0)),
    wacValue: sumReportMoney(products.map((product) => product.wacValue ?? 0)),
    revenue: sumReportMoney(products.map((product) => product.revenue ?? 0)),
    cogs: sumReportMoney(products.map((product) => product.cogs ?? 0)),
    grossProfit: sumReportMoney(products.map((product) => product.grossProfit ?? 0)),
  };
}
