import { apiClient } from "./client";

export interface SalesOrderItemRecord {
  id: string;
  salesOrderId: string;
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  orderedQty: number;
  reservedQty: number;
  dispatchedQty: number;
  backorderQty: number;
  unitPrice: number;
  lineTotal: number;
  cogsAmount: number | null;
}

export interface SalesOrderRecord {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string | null;
  warehouseId: string;
  warehouseName: string;
  status: string;
  totalAmount: number;
  totalCogs: number | null;
  grossProfit: number | null;
  notes: string | null;
  createdByName: string;
  createdAt: string;
  items: SalesOrderItemRecord[];
}

export function listSalesOrders() {
  return apiClient<{ orders: SalesOrderRecord[] }>("/api/sales");
}

export function createSalesOrder(data: {
  warehouseId: string;
  customerName: string;
  customerPhone?: string;
  notes?: string;
  items: Array<{ productId: string; orderedQty: number; unitPrice: number }>;
}) {
  return apiClient<{ id: string; orderNumber: string; status: string; totalAmount: number }>(
    "/api/sales",
    { method: "POST", body: JSON.stringify(data) },
  );
}

export function reserveSalesOrder(orderId: string) {
  return apiClient<{ id: string; status: string; reservedNow: number; hasBackorder: boolean }>(
    `/api/sales/${encodeURIComponent(orderId)}/reserve`,
    { method: "POST" },
  );
}

export function dispatchSalesOrder(
  orderId: string,
  items?: Array<{ salesOrderItemId: string; dispatchQty: number; batchId?: string }>,
) {
  return apiClient<{ id: string; status: string; dispatchedNow: number; cogsAdded: number | null }>(
    `/api/sales/${encodeURIComponent(orderId)}/dispatch`,
    { method: "POST", body: JSON.stringify(items ? { items } : {}) },
  );
}

export function cancelSalesOrder(orderId: string) {
  return apiClient<{ id: string; status: string }>(
    `/api/sales/${encodeURIComponent(orderId)}/cancel`,
    { method: "POST" },
  );
}
