import { apiClient } from "./client";

export interface TransferItemRecord {
  id: string;
  transferId: string;
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  requestedQty: number;
  dispatchedQty: number;
  receivedQty: number;
  discrepancyNote: string | null;
}

export interface TransferRecord {
  id: string;
  transferNumber: string;
  fromWarehouseId: string;
  fromWarehouseName: string;
  toWarehouseId: string;
  toWarehouseName: string;
  status: string;
  notes: string | null;
  requestedByName: string;
  approvedByName: string | null;
  approvedAt: string | null;
  dispatchedAt: string | null;
  receivedAt: string | null;
  createdAt: string;
  items: TransferItemRecord[];
}

export function listTransfers() {
  return apiClient<{ transfers: TransferRecord[] }>("/api/transfers");
}

export function createTransfer(data: {
  fromWarehouseId: string;
  toWarehouseId: string;
  notes?: string;
  items: Array<{ productId: string; requestedQty: number }>;
}) {
  return apiClient<{ id: string; transferNumber: string; status: string }>(
    "/api/transfers",
    { method: "POST", body: JSON.stringify(data) },
  );
}

export function approveTransfer(transferId: string) {
  return apiClient<{ id: string; status: string }>(
    `/api/transfers/${encodeURIComponent(transferId)}/approve`,
    { method: "POST" },
  );
}

export function dispatchTransfer(transferId: string) {
  return apiClient<{ id: string; status: string }>(
    `/api/transfers/${encodeURIComponent(transferId)}/dispatch`,
    { method: "POST" },
  );
}

export function receiveTransfer(
  transferId: string,
  items: Array<{ transferItemId: string; receivedQty: number; discrepancyNote?: string }>,
) {
  return apiClient<{ id: string; status: string }>(
    `/api/transfers/${encodeURIComponent(transferId)}/receive`,
    { method: "POST", body: JSON.stringify({ items }) },
  );
}
