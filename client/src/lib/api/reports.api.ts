import type { ReportDateRange } from "../report-range";
import { apiClient } from "./client";

export interface ReportProductRow {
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

export interface ReportWarehouseRow {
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

export interface ReportsSummary {
  currency: string;
  range: ReportDateRange;
  generatedAt: string;
  canViewFinancials: boolean;
  totals: {
    availableQty: number;
    receivedQty: number;
    dispatchedQty: number;
    fifoValue: number | null;
    wacValue: number | null;
    revenue: number | null;
    cogs: number | null;
    grossProfit: number | null;
  };
  products: ReportProductRow[];
  warehouses: ReportWarehouseRow[];
}

export function getReportsSummary(range: ReportDateRange) {
  const params = new URLSearchParams({
    from: range.from,
    to: range.to,
  });
  return apiClient<ReportsSummary>(`/api/reports/summary?${params.toString()}`);
}
