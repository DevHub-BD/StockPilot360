"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Search, Pencil, Trash2, FolderTree, Package } from "lucide-react";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import EmptyState from "@/components/ui/EmptyState";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import Skeleton from "@/components/ui/Skeleton";
import Table from "@/components/ui/Table";
import { useAccess } from "@/components/layout/AccessProvider";
import { useDebounce } from "@/hooks/useDebounce";
import { formatBDT } from "@/lib/formatters";
import { formatLoadedCount, shouldShowEmptyState } from "@/lib/load-state";
import { hasPermission } from "@/lib/permissions";
import {
  createCategory,
  createProduct,
  deleteCategory,
  deleteProduct,
  listCategories,
  listProducts,
  updateCategory,
  updateProduct,
  type CategoryRecord,
  type ProductRecord,
} from "@/lib/api/products.api";
import { categorySchema, productSchema } from "@/lib/validation/product.schema";

const emptyProductForm = {
  name: "",
  sku: "",
  barcode: "",
  categoryId: "",
  description: "",
  unit: "pcs",
  buyPrice: "0",
  salePrice: "0",
  minStock: "0",
  maxStock: "0",
  status: "ACTIVE" as "ACTIVE" | "INACTIVE",
};

export default function ProductsWorkspace() {
  const { profile } = useAccess();
  const perms = profile?.permissions ?? [];
  const canCreate = hasPermission(perms, "product:create");
  const canUpdate = hasPermission(perms, "product:update");
  const canDelete = hasPermission(perms, "product:delete");

  const [tab, setTab] = useState<"products" | "categories">("products");
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const debouncedSearch = useDebounce(search, 300);

  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Product modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null);
  const [productForm, setProductForm] = useState(emptyProductForm);
  const [productErrors, setProductErrors] = useState<Record<string, string>>({});
  const [savingProduct, setSavingProduct] = useState(false);

  // Category modal state
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryRecord | null>(null);
  const [categoryForm, setCategoryForm] = useState({ name: "", parentId: "" });
  const [categoryErrors, setCategoryErrors] = useState<Record<string, string>>({});
  const [savingCategory, setSavingCategory] = useState(false);

  // Delete confirm state
  const [deleteTarget, setDeleteTarget] = useState<{
    type: "product" | "category";
    id: string;
    name: string;
  } | null>(null);

  const fetchCatalog = useCallback(async () => {
    const [catRes, prodRes] = await Promise.all([
      listCategories(),
      listProducts({
        search: debouncedSearch || undefined,
        categoryId: categoryFilter || undefined,
        page,
        pageSize: 20,
      }),
    ]);
    return { catRes, prodRes };
  }, [debouncedSearch, categoryFilter, page]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { catRes, prodRes } = await fetchCatalog();
      setCategories(catRes.categories);
      setProducts(prodRes.products);
      setTotal(prodRes.pagination.total);
      setTotalPages(prodRes.pagination.totalPages);
      setLoaded(true);
    } catch (cause) {
      setLoaded(false);
      setError(cause instanceof Error ? cause.message : "Failed to load catalog.");
    } finally {
      setLoading(false);
    }
  }, [fetchCatalog]);

  useEffect(() => {
    let active = true;
    fetchCatalog()
      .then(({ catRes, prodRes }) => {
        if (!active) return;
        setCategories(catRes.categories);
        setProducts(prodRes.products);
        setTotal(prodRes.pagination.total);
        setTotalPages(prodRes.pagination.totalPages);
        setLoaded(true);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setLoaded(false);
        setError(cause instanceof Error ? cause.message : "Failed to load catalog.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchCatalog]);

  const openCreateProduct = () => {
    setEditingProduct(null);
    setProductForm(emptyProductForm);
    setProductErrors({});
    setProductModalOpen(true);
  };

  const openEditProduct = (product: ProductRecord) => {
    setEditingProduct(product);
    setProductForm({
      name: product.name,
      sku: product.sku,
      barcode: product.barcode ?? "",
      categoryId: product.categoryId ?? "",
      description: product.description ?? "",
      unit: product.unit,
      buyPrice: String(product.buyPrice),
      salePrice: String(product.salePrice),
      minStock: String(product.minStock),
      maxStock: String(product.maxStock),
      status: product.status,
    });
    setProductErrors({});
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = productSchema.safeParse(productForm);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        if (issue.path[0]) fieldErrors[String(issue.path[0])] = issue.message;
      }
      setProductErrors(fieldErrors);
      return;
    }

    setSavingProduct(true);
    setProductErrors({});
    setError("");
    setNotice("");
    try {
      if (editingProduct) {
        await updateProduct(editingProduct.id, parsed.data);
        setNotice("Product updated.");
      } else {
        await createProduct(parsed.data);
        setNotice("Product created.");
      }
      setProductModalOpen(false);
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save product.");
    } finally {
      setSavingProduct(false);
    }
  };

  const openCreateCategory = () => {
    setEditingCategory(null);
    setCategoryForm({ name: "", parentId: "" });
    setCategoryErrors({});
    setCategoryModalOpen(true);
  };

  const openEditCategory = (category: CategoryRecord) => {
    setEditingCategory(category);
    setCategoryForm({ name: category.name, parentId: category.parentId ?? "" });
    setCategoryErrors({});
    setCategoryModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = categorySchema.safeParse(categoryForm);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        if (issue.path[0]) fieldErrors[String(issue.path[0])] = issue.message;
      }
      setCategoryErrors(fieldErrors);
      return;
    }

    setSavingCategory(true);
    setCategoryErrors({});
    setError("");
    setNotice("");
    try {
      if (editingCategory) {
        await updateCategory(editingCategory.id, parsed.data);
        setNotice("Category updated.");
      } else {
        await createCategory(parsed.data);
        setNotice("Category created.");
      }
      setCategoryModalOpen(false);
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save category.");
    } finally {
      setSavingCategory(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setError("");
    setNotice("");
    try {
      if (deleteTarget.type === "product") {
        await deleteProduct(deleteTarget.id);
        setNotice(`Deleted product "${deleteTarget.name}".`);
      } else {
        await deleteCategory(deleteTarget.id);
        setNotice(`Deleted category "${deleteTarget.name}".`);
      }
      setDeleteTarget(null);
      await loadData();
    } catch (cause) {
      setDeleteTarget(null);
      setError(cause instanceof Error ? cause.message : "Delete failed.");
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Products & Categories</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage SKUs, barcodes, pricing in BDT (৳), and reorder thresholds.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canCreate && tab === "categories" && (
            <Button onClick={openCreateCategory} className="inline-flex items-center gap-2">
              <Plus size={16} /> Add Category
            </Button>
          )}
          {canCreate && tab === "products" && (
            <Button onClick={openCreateProduct} className="inline-flex items-center gap-2">
              <Plus size={16} /> Add Product
            </Button>
          )}
        </div>
      </div>

      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab("products")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
            tab === "products"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-slate-600 hover:text-slate-900"
          }`}
        >
          <Package size={16} /> Products{formatLoadedCount(loading, loaded, total)}
        </button>
        <button
          type="button"
          onClick={() => setTab("categories")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
            tab === "categories"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-slate-600 hover:text-slate-900"
          }`}
        >
          <FolderTree size={16} /> Categories{formatLoadedCount(loading, loaded, categories.length)}
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between rounded-lg bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => void loadData()} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}
      {notice && (
        <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
          {notice}
        </p>
      )}

      {tab === "products" && (loaded || loading) && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by name, SKU, or barcode..."
                className="pl-9 py-2.5"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">All categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : shouldShowEmptyState(loading, loaded, products.length) ? (
            <EmptyState
              title="No products found"
              description={
                search || categoryFilter
                  ? "Try clearing your search or category filter."
                  : "Add your first product to start tracking inventory and orders."
              }
            />
          ) : (
            <div className="space-y-4">
              <Table
                headers={[
                  "Product / SKU",
                  "Category",
                  "Buy / Sale",
                  "Available",
                  "Min / Max",
                  "Status",
                  ...(canUpdate || canDelete ? ["Actions"] : []),
                ]}
              >
                {products.map((product) => (
                  <tr key={product.id} className="border-t border-slate-100 bg-white">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{product.name}</p>
                      <p className="text-xs text-slate-500">
                        {product.sku}
                        {product.barcode ? ` · ${product.barcode}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{product.categoryName ?? "—"}</td>
                    <td className="px-4 py-3 text-slate-700">
                      <div>{formatBDT(product.buyPrice)}</div>
                      <div className="text-xs text-slate-500">Sale: {formatBDT(product.salePrice)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`font-semibold ${
                          (product.availableQty ?? 0) <= product.minStock
                            ? "text-amber-700"
                            : "text-slate-900"
                        }`}
                      >
                        {product.availableQty ?? 0} {product.unit}
                      </span>
                      {(product.reservedQty ?? 0) > 0 && (
                        <p className="text-xs text-slate-500">{product.reservedQty} reserved</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {product.minStock} / {product.maxStock}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          product.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {product.status}
                      </span>
                    </td>
                    {(canUpdate || canDelete) && (
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {canUpdate && (
                            <button
                              type="button"
                              onClick={() => openEditProduct(product)}
                              aria-label={`Edit ${product.name}`}
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                            >
                              <Pencil size={15} />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({ type: "product", id: product.id, name: product.name })
                              }
                              aria-label={`Delete ${product.name}`}
                              className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </Table>

              {totalPages > 1 && (
                <div className="flex items-center justify-between text-sm text-slate-600">
                  <span>
                    Page {page} of {totalPages} ({total} total)
                  </span>
                  <div className="flex gap-2">
                    <Button
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="bg-slate-200 text-slate-800"
                    >
                      Previous
                    </Button>
                    <Button
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="bg-slate-200 text-slate-800"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === "categories" && (loaded || loading) && (
        <div>
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : shouldShowEmptyState(loading, loaded, categories.length) ? (
            <EmptyState
              title="No categories yet"
              description="Create categories to organize your product catalog."
            />
          ) : (
            <Table
              headers={[
                "Category Name",
                "Parent Category",
                "Products",
                ...(canUpdate || canDelete ? ["Actions"] : []),
              ]}
            >
              {categories.map((cat) => (
                <tr key={cat.id} className="border-t border-slate-100 bg-white">
                  <td className="px-4 py-3 font-medium text-slate-900">{cat.name}</td>
                  <td className="px-4 py-3 text-slate-600">{cat.parentName ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{cat.productCount ?? 0}</td>
                  {(canUpdate || canDelete) && (
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {canUpdate && (
                          <button
                            type="button"
                            onClick={() => openEditCategory(cat)}
                            aria-label={`Edit ${cat.name}`}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                          >
                            <Pencil size={15} />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({ type: "category", id: cat.id, name: cat.name })
                            }
                            aria-label={`Delete ${cat.name}`}
                            className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </Table>
          )}
        </div>
      )}

      {/* Product Create/Edit Modal */}
      <Modal
        open={productModalOpen}
        title={editingProduct ? "Edit Product" : "Add Product"}
        onClose={() => setProductModalOpen(false)}
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Name</label>
              <Input
                value={productForm.name}
                onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                placeholder="Basmati Rice 5kg"
                required
              />
              {productErrors.name && <p className="mt-1 text-xs text-red-600">{productErrors.name}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">SKU</label>
              <Input
                value={productForm.sku}
                onChange={(e) => setProductForm({ ...productForm, sku: e.target.value.toUpperCase() })}
                placeholder="RICE-5KG"
                required
              />
              {productErrors.sku && <p className="mt-1 text-xs text-red-600">{productErrors.sku}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Barcode</label>
              <Input
                value={productForm.barcode}
                onChange={(e) => setProductForm({ ...productForm, barcode: e.target.value })}
                placeholder="8901234567890"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Category</label>
              <select
                value={productForm.categoryId}
                onChange={(e) => setProductForm({ ...productForm, categoryId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm"
              >
                <option value="">Uncategorized</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Unit</label>
              <Input
                value={productForm.unit}
                onChange={(e) => setProductForm({ ...productForm, unit: e.target.value })}
                placeholder="pcs, kg, box"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Buy Price (৳)</label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={productForm.buyPrice}
                onChange={(e) => setProductForm({ ...productForm, buyPrice: e.target.value })}
              />
              {productErrors.buyPrice && <p className="mt-1 text-xs text-red-600">{productErrors.buyPrice}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Sale Price (৳)</label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={productForm.salePrice}
                onChange={(e) => setProductForm({ ...productForm, salePrice: e.target.value })}
              />
              {productErrors.salePrice && <p className="mt-1 text-xs text-red-600">{productErrors.salePrice}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Min Stock</label>
              <Input
                type="number"
                min="0"
                value={productForm.minStock}
                onChange={(e) => setProductForm({ ...productForm, minStock: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Max Stock</label>
              <Input
                type="number"
                min="0"
                value={productForm.maxStock}
                onChange={(e) => setProductForm({ ...productForm, maxStock: e.target.value })}
              />
              {productErrors.maxStock && <p className="mt-1 text-xs text-red-600">{productErrors.maxStock}</p>}
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Status</label>
              <select
                value={productForm.status}
                onChange={(e) =>
                  setProductForm({ ...productForm, status: e.target.value as "ACTIVE" | "INACTIVE" })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm"
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={() => setProductModalOpen(false)} className="bg-slate-200 text-slate-800">
              Cancel
            </Button>
            <Button type="submit" disabled={savingProduct}>
              {savingProduct ? "Saving..." : editingProduct ? "Save Changes" : "Create Product"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Category Create/Edit Modal */}
      <Modal
        open={categoryModalOpen}
        title={editingCategory ? "Edit Category" : "Add Category"}
        onClose={() => setCategoryModalOpen(false)}
      >
        <form onSubmit={handleSaveCategory} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Category Name</label>
            <Input
              value={categoryForm.name}
              onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
              placeholder="Groceries"
              required
            />
            {categoryErrors.name && <p className="mt-1 text-xs text-red-600">{categoryErrors.name}</p>}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Parent Category (optional)</label>
            <select
              value={categoryForm.parentId}
              onChange={(e) => setCategoryForm({ ...categoryForm, parentId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm"
            >
              <option value="">None (top-level)</option>
              {categories
                .filter((c) => c.id !== editingCategory?.id)
                .map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={() => setCategoryModalOpen(false)} className="bg-slate-200 text-slate-800">
              Cancel
            </Button>
            <Button type="submit" disabled={savingCategory}>
              {savingCategory ? "Saving..." : editingCategory ? "Save Changes" : "Create Category"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.type ?? "item"}?`}
        description={`Are you sure you want to delete "${deleteTarget?.name ?? ""}"? This action cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={() => void handleConfirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </section>
  );
}
