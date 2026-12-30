import { apiClient } from "./client";

export interface DashboardActivity {
  id: string;
  title: string;
  description: string;
  status: string;
  createdAt: string;
}

export interface DashboardSummary {
  role: string;
  currency: string;
  subscription: {
    plan: string;
    trialEndsAt: string | null;
    trialDaysLeft: number | null;
    trialExpired: boolean;
  } | null;
  kpis: {
    totalProducts: number | null;
    totalOrders: number | null;
    todayOrders: number | null;
    pendingOrders: number | null;
    backorderQty: number | null;
    reservedStock: number | null;
    dispatchedThisMonth: number | null;
    totalRevenue: number | null;
    totalCogs: number | null;
    grossProfit: number | null;
    marginPercent: number | null;
    fifoStockValue: number | null;
    wacStockValue: number | null;
    lowStockItems: number | null;
    expiringSoonBatches: number | null;
    damagedOrQuarantineQty: number | null;
    warehouseCount: number;
    pendingTransfers: number | null;
    pendingPos: number | null;
    openPos: number | null;
    partialPos: number | null;
    pendingCounts: number | null;
    outstandingPayable: number | null;
    totalPaid: number | null;
    totalUsers: number | null;
    activeUsers: number | null;
    disabledUsers: number | null;
  };
  pendingApprovals: {
    purchaseOrders: number;
    transfers: number;
    stockCounts: number;
  } | null;
  warehouseStock: Array<{
    name: string;
    availableQty: number;
    reservedQty: number;
  }>;
  activities: DashboardActivity[];
}

export function getDashboardSummary() {
  return apiClient<DashboardSummary>("/api/dashboard/summary");
}
