"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Lock, Truck, XCircle } from "lucide-react";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import EmptyState from "@/components/ui/EmptyState";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import Skeleton from "@/components/ui/Skeleton";
import Table from "@/components/ui/Table";
import { useAccess } from "@/components/layout/AccessProvider";
import { listProducts, type ProductRecord } from "@/lib/api/products.api";
import { listWarehouses, type WarehouseRecord } from "@/lib/api/warehouses.api";
import {
  cancelSalesOrder,
  createSalesOrder,
  dispatchSalesOrder,
  listSalesOrders,
  reserveSalesOrder,
  type SalesOrderRecord,
} from "@/lib/api/sales.api";
import { formatBDT, formatDate } from "@/lib/formatters";
import { shouldShowEmptyState } from "@/lib/load-state";
import { hasPermission } from "@/lib/permissions";

export default function SalesWorkspace() {
  const { profile } = useAccess();
  const perms = profile?.permissions ?? [];
  const canCreate = hasPermission(perms, "sales_order:create");
  const canReserve = hasPermission(perms, "reservation:manage");
  const canDispatch = hasPermission(perms, "dispatch:create");
  const canUpdate = hasPermission(perms, "sales_order:update");
  const canSeeProfit =
    profile?.role === "OWNER" || profile?.role === "FINANCE_OFFICER";

  const [orders, setOrders] = useState<SalesOrderRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    warehouseId: "",
    customerName: "",
    customerPhone: "",
    productId: "",
    orderedQty: "1",
    unitPrice: "0",
    notes: "",
  });

  const [dispatchOrder, setDispatchOrder] = useState<SalesOrderRecord | null>(null);
  const [dispatchQtys, setDispatchQtys] = useState<Record<string, string>>({});
  const [cancelTarget, setCancelTarget] = useState<SalesOrderRecord | null>(null);

  const fetchAll = useCallback(async () => {
    const [ordRes, prodRes, whRes] = await Promise.all([
      listSalesOrders(),
      listProducts({ pageSize: 100 }),
      listWarehouses(),
    ]);
    return {
      orders: ordRes.orders,
      products: prodRes.products,
      warehouses: whRes.warehouses,
    };
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchAll();
      setOrders(data.orders);
      setProducts(data.products);
      setWarehouses(data.warehouses);
      setLoaded(true);
    } catch (cause) {
      setLoaded(false);
      setError(cause instanceof Error ? cause.message : "Failed to load sales orders.");
    } finally {
      setLoading(false);
    }
  }, [fetchAll]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((data) => {
        if (!active) return;
        setOrders(data.orders);
        setProducts(data.products);
        setWarehouses(data.warehouses);
        setLoaded(true);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setLoaded(false);
        setError(cause instanceof Error ? cause.message : "Failed to load sales orders.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAll]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const res = await createSalesOrder({
        warehouseId: form.warehouseId,
        customerName: form.customerName,
        customerPhone: form.customerPhone || undefined,
        notes: form.notes || undefined,
        items: [
          {
            productId: form.productId,
            orderedQty: Number(form.orderedQty),
            unitPrice: Number(form.unitPrice),
          },
        ],
      });
      setCreateOpen(false);
      setForm({ warehouseId: "", customerName: "", customerPhone: "", productId: "", orderedQty: "1", unitPrice: "0", notes: "" });
      setNotice(`Sales order ${res.orderNumber} created (${formatBDT(res.totalAmount)}).`);
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create order.");
    }
  };

  const handleReserve = async (order: SalesOrderRecord) => {
    setError("");
    setNotice("");
    try {
      const res = await reserveSalesOrder(order.id);
      setNotice(
        res.hasBackorder
          ? `Reserved ${res.reservedNow} unit(s) for ${order.orderNumber}. Remaining moved to BACKORDER.`
          : `All available stock reserved for ${order.orderNumber} (${res.status}).`,
      );
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not reserve stock.");
    }
  };

  const openDispatchModal = (order: SalesOrderRecord) => {
    setDispatchOrder(order);
    const map: Record<string, string> = {};
    for (const item of order.items) {
      map[item.id] = String(item.reservedQty);
    }
    setDispatchQtys(map);
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchOrder) return;
    setError("");
    setNotice("");
    try {
      const items = dispatchOrder.items
        .map((i) => ({ salesOrderItemId: i.id, dispatchQty: Number(dispatchQtys[i.id] ?? 0) }))
        .filter((i) => i.dispatchQty > 0);
      const res = await dispatchSalesOrder(dispatchOrder.id, items);
      setDispatchOrder(null);
      setNotice(
        canSeeProfit && res.cogsAdded !== null
          ? `Dispatched ${res.dispatchedNow} unit(s). FIFO COGS recorded: ${formatBDT(res.cogsAdded)}. Status: ${res.status}.`
          : `Dispatched ${res.dispatchedNow} unit(s). Status: ${res.status}.`,
      );
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Dispatch failed.");
    }
  };

  const handleCancel = async () => {
    if (!cancelTarget) return;
    setError("");
    setNotice("");
    try {
      await cancelSalesOrder(cancelTarget.id);
      setCancelTarget(null);
      setNotice(`Order ${cancelTarget.orderNumber} cancelled and reserved stock released.`);
      await loadData();
    } catch (cause) {
      setCancelTarget(null);
      setError(cause instanceof Error ? cause.message : "Cancel failed.");
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Sales & Fulfillment</h1>
          <p className="mt-1 text-sm text-slate-500">
            Create sales orders, atomically reserve stock (preventing oversell), and dispatch using eligible FIFO batches.
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-2">
            <Plus size={16} /> New Sales Order
          </Button>
        )}
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between rounded-lg bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => void loadData()} className="font-semibold underline">Retry</button>
        </div>
      )}
      {notice && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">{notice}</p>}

      {loading ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
      ) : !loaded ? null : shouldShowEmptyState(loading, loaded, orders.length) ? (
        <EmptyState title="No sales orders yet" description="Create your first sales order to reserve and dispatch stock." />
      ) : (
        <Table headers={["Order #", "Customer / Godown", "Items (Res / Disp / BO)", canSeeProfit ? "Total / COGS" : "Total", "Status", "Actions"]}>
          {orders.map((order) => (
            <tr key={order.id} className="border-t border-slate-100 bg-white">
              <td className="px-4 py-3">
                <p className="font-semibold text-slate-900">{order.orderNumber}</p>
                <p className="text-xs text-slate-500">{formatDate(order.createdAt)}</p>
              </td>
              <td className="px-4 py-3">
                <p className="font-medium text-slate-900">{order.customerName}</p>
                <p className="text-xs text-slate-500">{order.warehouseName}</p>
              </td>
              <td className="px-4 py-3 text-xs text-slate-700">
                {order.items.map((i) => (
                  <div key={i.id}>
                    {i.productName}: {i.orderedQty} ord · <span className="text-blue-700">{i.reservedQty} res</span> · <span className="text-emerald-700">{i.dispatchedQty} disp</span>
                    {i.backorderQty > 0 && <span className="text-amber-700"> · {i.backorderQty} BO</span>}
                  </div>
                ))}
              </td>
              <td className="px-4 py-3 text-xs">
                <p className="font-semibold text-slate-900">{formatBDT(order.totalAmount)}</p>
                {canSeeProfit && order.totalCogs !== null && (
                  <p className="text-slate-500">COGS: {formatBDT(order.totalCogs)}</p>
                )}
              </td>
              <td className="px-4 py-3">
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800">{order.status}</span>
              </td>
              <td className="px-4 py-3">
                <div className="flex flex-wrap gap-2">
                  {canReserve && !["CANCELLED", "DISPATCHED"].includes(order.status) && order.items.some((i) => i.orderedQty > i.dispatchedQty + i.reservedQty) && (
                    <button
                      type="button"
                      onClick={() => void handleReserve(order)}
                      className="inline-flex items-center gap-1 rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      <Lock size={13} /> Reserve
                    </button>
                  )}
                  {canDispatch && !["CANCELLED", "DISPATCHED"].includes(order.status) && order.items.some((i) => i.reservedQty > 0) && (
                    <button
                      type="button"
                      onClick={() => openDispatchModal(order)}
                      className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      <Truck size={13} /> Dispatch
                    </button>
                  )}
                  {canUpdate && !["CANCELLED", "DISPATCHED"].includes(order.status) && (
                    <button
                      type="button"
                      onClick={() => setCancelTarget(order)}
                      className="inline-flex items-center gap-1 rounded bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      <XCircle size={13} /> Cancel
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </Table>
      )}

      {/* Create Sales Order Modal */}
      <Modal open={createOpen} title="New Sales Order" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <select value={form.warehouseId} onChange={(e) => setForm({ ...form, warehouseId: e.target.value })} required className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm">
            <option value="">Select dispatch godown</option>
            {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
          <Input value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} placeholder="Customer name" required />
          <Input value={form.customerPhone} onChange={(e) => setForm({ ...form, customerPhone: e.target.value })} placeholder="Customer phone (optional)" />
          <select
            value={form.productId}
            onChange={(e) => {
              const p = products.find((item) => item.id === e.target.value);
              setForm({ ...form, productId: e.target.value, unitPrice: p ? String(p.salePrice) : form.unitPrice });
            }}
            required
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm"
          >
            <option value="">Select product</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.availableQty ?? 0} avail)</option>)}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <Input type="number" min="1" value={form.orderedQty} onChange={(e) => setForm({ ...form, orderedQty: e.target.value })} placeholder="Qty" required />
            <Input type="number" min="0" step="0.01" value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: e.target.value })} placeholder="Unit price (৳)" required />
          </div>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setCreateOpen(false)} className="bg-slate-200 text-slate-800">Cancel</Button>
            <Button type="submit">Create Order</Button>
          </div>
        </form>
      </Modal>

      {/* Dispatch Modal */}
      <Modal open={Boolean(dispatchOrder)} title={`Dispatch — ${dispatchOrder?.orderNumber ?? ""}`} onClose={() => setDispatchOrder(null)}>
        <form onSubmit={handleDispatch} className="space-y-4">
          <p className="text-xs text-slate-500">
            Expired, damaged, blocked, and quarantine batches are automatically excluded. FIFO cost layers are consumed oldest-first.
          </p>
          {dispatchOrder?.items.map((item) => (
            <div key={item.id} className="rounded-lg border border-slate-200 p-3 text-sm">
              <p className="font-semibold">{item.productName} (Reserved: {item.reservedQty} {item.unit})</p>
              <Input
                type="number"
                min="0"
                max={item.reservedQty}
                value={dispatchQtys[item.id] ?? "0"}
                onChange={(e) => setDispatchQtys({ ...dispatchQtys, [item.id]: e.target.value })}
                className="mt-2"
              />
            </div>
          ))}
          <div className="flex justify-end gap-2">
            <Button onClick={() => setDispatchOrder(null)} className="bg-slate-200 text-slate-800">Cancel</Button>
            <Button type="submit">Confirm Dispatch</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel sales order?"
        description={`Cancel "${cancelTarget?.orderNumber ?? ""}"? Any reserved stock will be returned to available inventory.`}
        confirmLabel="Cancel Order"
        onConfirm={() => void handleCancel()}
        onClose={() => setCancelTarget(null)}
      />
    </section>
  );
}
