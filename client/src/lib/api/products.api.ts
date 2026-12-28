import { apiClient } from "./client";

export interface CategoryRecord {
  id: string;
  name: string;
  parentId: string | null;
  parentName?: string | null;
  productCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductRecord {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  categoryId: string | null;
  categoryName?: string | null;
  description: string | null;
  unit: string;
  buyPrice: number;
  salePrice: number;
  avgUnitCost: number;
  minStock: number;
  maxStock: number;
  status: "ACTIVE" | "INACTIVE";
  availableQty?: number;
  reservedQty?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductsResponse {
  products: ProductRecord[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface ProductPayload {
  name: string;
  sku: string;
  barcode?: string;
  categoryId?: string;
  description?: string;
  unit: string;
  buyPrice: number;
  salePrice: number;
  minStock: number;
  maxStock: number;
  status: "ACTIVE" | "INACTIVE";
}

export function listCategories() {
  return apiClient<{ categories: CategoryRecord[] }>("/api/products/categories");
}

export function createCategory(data: { name: string; parentId?: string }) {
  return apiClient<{ category: CategoryRecord }>("/api/products/categories", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateCategory(id: string, data: { name: string; parentId?: string }) {
  return apiClient<{ category: CategoryRecord }>(
    `/api/products/categories/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify(data) },
  );
}

export async function deleteCategory(id: string) {
  await apiClient<null>(`/api/products/categories/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function listProducts(params: {
  search?: string;
  categoryId?: string;
  status?: string;
  page?: number;
  pageSize?: number;
} = {}) {
  const qs = new URLSearchParams();
  if (params.search) qs.set("search", params.search);
  if (params.categoryId) qs.set("categoryId", params.categoryId);
  if (params.status) qs.set("status", params.status);
  if (params.page) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));
  const query = qs.toString();
  return apiClient<ProductsResponse>(`/api/products${query ? `?${query}` : ""}`);
}

export function createProduct(data: ProductPayload) {
  return apiClient<{ product: ProductRecord }>("/api/products", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateProduct(id: string, data: ProductPayload) {
  return apiClient<{ product: ProductRecord }>(
    `/api/products/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify(data) },
  );
}

export async function deleteProduct(id: string) {
  await apiClient<null>(`/api/products/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
