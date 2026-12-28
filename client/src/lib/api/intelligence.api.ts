import { apiClient } from "./client";

export interface ReorderSuggestion {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  minStock: number;
  maxStock: number;
  availableQty: number;
  reservedQty: number;
  pendingPoQty: number;
  buyPrice: number;
  reorderQty: number;
  isLowStock: boolean;
  estimatedCost: number;
}

export interface ExpiryAlert {
  batchId: string;
  batchNo: string;
  expiryDate: string;
  status: string;
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  warehouseName: string;
  availableQty: number;
  expiredQty: number;
  daysRemaining: number;
  isExpired: boolean;
}

export interface IntelligenceSummary {
  counts: {
    lowStockCount: number;
    reorderCount: number;
    expiringSoonCount: number;
    expiredCount: number;
  };
  reorderSuggestions: ReorderSuggestion[];
  expiryAlerts: ExpiryAlert[];
}

export function getIntelligenceSummary() {
  return apiClient<IntelligenceSummary>("/api/intelligence/summary");
}
