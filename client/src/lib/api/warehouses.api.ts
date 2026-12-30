import { apiClient } from "./client";

export interface WarehouseRecord {
  id: string;
  name: string;
  code: string | null;
  address: string;
  status: "ACTIVE" | "INACTIVE";
  binCount?: number;
  availableQty?: number;
  reservedQty?: number;
  inTransitQty?: number;
  createdAt: string;
  updatedAt: string;
}

export interface BinRecord {
  id: string;
  warehouseId: string;
  code: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StockBalanceRecord {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  warehouseId: string;
  warehouseName: string;
  batchId: string | null;
  batchNo: string | null;
  expiryDate: string | null;
  batchStatus: string | null;
  availableQty: number;
  reservedQty: number;
  damagedQty: number;
  blockedQty: number;
  inTransitQty: number;
  expiredQty: number;
  updatedAt: string;
}

export interface StockLedgerRecord {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  warehouseId: string;
  warehouseName: string;
  batchId: string | null;
  batchNo: string | null;
  movementType: string;
  qty: number;
  unitCost: number | null;
  refType: string | null;
  refId: string | null;
  reason: string | null;
  actorName: string;
  createdAt: string;
}

export function listWarehouses() {
  return apiClient<{ warehouses: WarehouseRecord[] }>("/api/warehouses");
}

export function createWarehouse(data: {
  name: string;
  code?: string;
  address?: string;
  status: "ACTIVE" | "INACTIVE";
}) {
  return apiClient<{ warehouse: WarehouseRecord }>("/api/warehouses", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateWarehouse(
  id: string,
  data: { name: string; code?: string; address?: string; status: "ACTIVE" | "INACTIVE" },
) {
  return apiClient<{ warehouse: WarehouseRecord }>(
    `/api/warehouses/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify(data) },
  );
}

export async function deleteWarehouse(id: string) {
  await apiClient<null>(`/api/warehouses/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function listBins(warehouseId: string) {
  return apiClient<{ bins: BinRecord[] }>(
    `/api/warehouses/${encodeURIComponent(warehouseId)}/bins`,
  );
}

export function createBin(
  warehouseId: string,
  data: { code: string; description?: string },
) {
  return apiClient<{ bin: BinRecord }>(
    `/api/warehouses/${encodeURIComponent(warehouseId)}/bins`,
    { method: "POST", body: JSON.stringify(data) },
  );
}

export async function deleteBin(binId: string) {
  await apiClient<null>(`/api/warehouses/bins/${encodeURIComponent(binId)}`, {
    method: "DELETE",
  });
}

export function listStockBalances(params: {
  warehouseId?: string;
  search?: string;
} = {}) {
  const qs = new URLSearchParams();
  if (params.warehouseId) qs.set("warehouseId", params.warehouseId);
  if (params.search) qs.set("search", params.search);
  const query = qs.toString();
  return apiClient<{ balances: StockBalanceRecord[] }>(
    `/api/warehouses/stock-balances${query ? `?${query}` : ""}`,
  );
}

export function listStockLedger(params: { warehouseId?: string; limit?: number } = {}) {
  const qs = new URLSearchParams();
  if (params.warehouseId) qs.set("warehouseId", params.warehouseId);
  if (params.limit) qs.set("limit", String(params.limit));
  const query = qs.toString();
  return apiClient<{ entries: StockLedgerRecord[] }>(
    `/api/warehouses/stock-ledger${query ? `?${query}` : ""}`,
  );
}
