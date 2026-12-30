import { apiClient } from "./client";

export interface FinanceProductValuation {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  availableQty: number;
  avgUnitCost: number;
  layerQty: number;
  fifoValue: number;
  wacValue: number;
}

export interface FinanceSummary {
  currency: string;
  valuation: {
    totalFifoValuation: number;
    totalWacValuation: number;
  };
  profitability: {
    revenue: number;
    cogs: number;
    grossProfit: number;
    marginPercent: number;
    dispatchedOrders: number;
  };
  payables: {
    totalOrdered: number;
    totalPaid: number;
    totalPayable: number;
  };
  products: FinanceProductValuation[];
}

export function getFinanceSummary() {
  return apiClient<FinanceSummary>("/api/finance/summary");
}
