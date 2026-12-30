import { apiClient } from "./client";

export interface SupplierRecord {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  status: "ACTIVE" | "INACTIVE";
  totalOrdered?: number;
  totalPaid?: number;
  createdAt: string;
}

export interface PurchaseOrderItemRecord {
  id: string;
  purchaseOrderId: string;
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  orderedQty: number;
  receivedQty: number;
  unitCost: number;
  lineTotal: number;
}

export interface PurchaseOrderRecord {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  status: string;
  notes: string | null;
  totalAmount: number;
  createdByName: string;
  approvedByName: string | null;
  approvedAt: string | null;
  createdAt: string;
  items: PurchaseOrderItemRecord[];
}

export interface GrnRecord {
  id: string;
  grnNumber: string;
  purchaseOrderId: string;
  poNumber: string;
  warehouseName: string;
  notes: string | null;
  receivedByName: string;
  receivedAt: string;
  totalReceived: number;
  totalDamaged: number;
}

export interface SupplierPaymentRecord {
  id: string;
  supplierId: string;
  supplierName: string;
  purchaseOrderId: string | null;
  poNumber: string | null;
  amount: number;
  method: string;
  reference: string | null;
  paidAt: string;
  recordedByName: string;
}

export function listSuppliers() {
  return apiClient<{ suppliers: SupplierRecord[] }>("/api/procurement/suppliers");
}

export function createSupplier(data: {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  status?: "ACTIVE" | "INACTIVE";
}) {
  return apiClient<{ supplier: SupplierRecord }>("/api/procurement/suppliers", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function deleteSupplier(id: string) {
  await apiClient<null>(`/api/procurement/suppliers/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function listPurchaseOrders() {
  return apiClient<{ purchaseOrders: PurchaseOrderRecord[] }>(
    "/api/procurement/purchase-orders",
  );
}

export function createPurchaseOrder(data: {
  supplierId: string;
  notes?: string;
  items: Array<{ productId: string; orderedQty: number; unitCost: number }>;
}) {
  return apiClient<{ id: string; poNumber: string; status: string; totalAmount: number }>(
    "/api/procurement/purchase-orders",
    { method: "POST", body: JSON.stringify(data) },
  );
}

export function approvePurchaseOrder(poId: string) {
  return apiClient<{ id: string; status: string }>(
    `/api/procurement/purchase-orders/${encodeURIComponent(poId)}/approve`,
    { method: "POST" },
  );
}

export function listGrns() {
  return apiClient<{ grns: GrnRecord[] }>("/api/procurement/grns");
}

export function receiveGrn(data: {
  purchaseOrderId: string;
  warehouseId: string;
  notes?: string;
  items: Array<{
    purchaseOrderItemId: string;
    receivedQty: number;
    damagedQty: number;
    batchNo?: string;
    expiryDate?: string;
    unitCost?: number;
  }>;
}) {
  return apiClient<{ id: string; grnNumber: string; purchaseOrderStatus: string }>(
    "/api/procurement/grns",
    { method: "POST", body: JSON.stringify(data) },
  );
}

export function listSupplierPayments() {
  return apiClient<{ payments: SupplierPaymentRecord[] }>("/api/procurement/payments");
}

export function createSupplierPayment(data: {
  supplierId: string;
  purchaseOrderId?: string;
  amount: number;
  method: string;
  reference?: string;
}) {
  return apiClient<{ payment: SupplierPaymentRecord }>("/api/procurement/payments", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
