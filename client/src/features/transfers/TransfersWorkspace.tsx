"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, CheckCircle2, Truck, PackageCheck } from "lucide-react";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import Skeleton from "@/components/ui/Skeleton";
import Table from "@/components/ui/Table";
import { useAccess } from "@/components/layout/AccessProvider";
import { listProducts, type ProductRecord } from "@/lib/api/products.api";
import { listWarehouses, type WarehouseRecord } from "@/lib/api/warehouses.api";
import {
  approveTransfer,
  createTransfer,
  dispatchTransfer,
  listTransfers,
  receiveTransfer,
  type TransferRecord,
} from "@/lib/api/transfers.api";
import { formatDate } from "@/lib/formatters";
import { shouldShowEmptyState } from "@/lib/load-state";
import { hasPermission } from "@/lib/permissions";

export default function TransfersWorkspace() {
  const { profile } = useAccess();
  const perms = profile?.permissions ?? [];
  const canCreate = hasPermission(perms, "transfer:create");
  const canApprove = hasPermission(perms, "transfer:approve");
  const canDispatch = hasPermission(perms, "transfer:dispatch");
  const canReceive = hasPermission(perms, "transfer:receive");

  const [transfers, setTransfers] = useState<TransferRecord[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ fromWarehouseId: "", toWarehouseId: "", productId: "", requestedQty: "1", notes: "" });

  const [receiveTarget, setReceiveTarget] = useState<TransferRecord | null>(null);
  const [receiveLines, setReceiveLines] = useState<Record<string, { receivedQty: string; discrepancyNote: string }>>({});

  const fetchAll = useCallback(async () => {
    const [trfRes, whRes, prodRes] = await Promise.all([
      listTransfers(),
      listWarehouses(),
      listProducts({ pageSize: 100 }),
    ]);
    return {
      transfers: trfRes.transfers,
      warehouses: whRes.warehouses,
      products: prodRes.products,
    };
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchAll();
      setTransfers(data.transfers);
      setWarehouses(data.warehouses);
      setProducts(data.products);
      setLoaded(true);
    } catch (cause) {
      setLoaded(false);
      setError(cause instanceof Error ? cause.message : "Failed to load transfers.");
    } finally {
      setLoading(false);
    }
  }, [fetchAll]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((data) => {
        if (!active) return;
        setTransfers(data.transfers);
        setWarehouses(data.warehouses);
        setProducts(data.products);
        setLoaded(true);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setLoaded(false);
        setError(cause instanceof Error ? cause.message : "Failed to load transfers.");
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
      const res = await createTransfer({
        fromWarehouseId: form.fromWarehouseId,
        toWarehouseId: form.toWarehouseId,
        notes: form.notes || undefined,
        items: [{ productId: form.productId, requestedQty: Number(form.requestedQty) }],
      });
      setCreateOpen(false);
      setForm({ fromWarehouseId: "", toWarehouseId: "", productId: "", requestedQty: "1", notes: "" });
      setNotice(`Transfer ${res.transferNumber} requested.`);
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not request transfer.");
    }
  };

  const handleApprove = async (trf: TransferRecord) => {
    setError("");
    setNotice("");
    try {
      await approveTransfer(trf.id);
      setNotice(`Transfer ${trf.transferNumber} approved.`);
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not approve transfer.");
    }
  };

  const handleDispatch = async (trf: TransferRecord) => {
    setError("");
    setNotice("");
    try {
      await dispatchTransfer(trf.id);
      setNotice(`Transfer ${trf.transferNumber} dispatched (stock now IN_TRANSIT).`);
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not dispatch transfer.");
    }
  };

  const openReceiveModal = (trf: TransferRecord) => {
    setReceiveTarget(trf);
    const map: Record<string, { receivedQty: string; discrepancyNote: string }> = {};
    for (const item of trf.items) {
      map[item.id] = { receivedQty: String(Math.max(0, item.dispatchedQty - item.receivedQty)), discrepancyNote: "" };
    }
    setReceiveLines(map);
  };

  const handleReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveTarget) return;
    setError("");
    setNotice("");
    try {
      const items = receiveTarget.items.map((item) => {
        const line = receiveLines[item.id];
        return {
          transferItemId: item.id,
          receivedQty: Number(line?.receivedQty ?? 0),
          discrepancyNote: line?.discrepancyNote || undefined,
        };
      });
      const res = await receiveTransfer(receiveTarget.id, items);
      setReceiveTarget(null);
      setNotice(`Transfer ${receiveTarget.transferNumber} updated to ${res.status}.`);
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not receive transfer.");
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inter-Warehouse Transfers</h1>
          <p className="mt-1 text-sm text-slate-500">
            Request → Approve → Dispatch (In-Transit) → Receive with discrepancy notes.
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-2">
            <Plus size={16} /> New Transfer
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
      ) : !loaded ? null : shouldShowEmptyState(loading, loaded, transfers.length) ? (
        <EmptyState title="No transfers yet" description="Create a transfer request to move stock between godowns." />
      ) : (
        <Table headers={["Transfer #", "Route", "Items", "Status", "Requested / Approved", "Actions"]}>
          {transfers.map((trf) => (
            <tr key={trf.id} className="border-t border-slate-100 bg-white">
              <td className="px-4 py-3">
                <p className="font-semibold text-slate-900">{trf.transferNumber}</p>
                <p className="text-xs text-slate-500">{formatDate(trf.createdAt)}</p>
              </td>
              <td className="px-4 py-3 text-sm">
                {trf.fromWarehouseName} → {trf.toWarehouseName}
              </td>
              <td className="px-4 py-3 text-xs text-slate-700">
                {trf.items.map((i) => (
                  <div key={i.id}>
                    {i.productName}: req {i.requestedQty} · disp {i.dispatchedQty} · rcv {i.receivedQty} {i.unit}
                    {i.discrepancyNote && <span className="block text-amber-700">Note: {i.discrepancyNote}</span>}
                  </div>
                ))}
              </td>
              <td className="px-4 py-3">
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">{trf.status}</span>
              </td>
              <td className="px-4 py-3 text-xs text-slate-600">
                <div>Req: {trf.requestedByName}</div>
                <div>App: {trf.approvedByName ?? "—"}</div>
              </td>
              <td className="px-4 py-3">
                <div className="flex flex-wrap gap-2">
                  {canApprove && trf.status === "REQUESTED" && (
                    <button
                      type="button"
                      onClick={() => void handleApprove(trf)}
                      className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"
                    >
                      <CheckCircle2 size={13} /> Approve
                    </button>
                  )}
                  {canDispatch && trf.status === "APPROVED" && (
                    <button
                      type="button"
                      onClick={() => void handleDispatch(trf)}
                      className="inline-flex items-center gap-1 rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700"
                    >
                      <Truck size={13} /> Dispatch
                    </button>
                  )}
                  {canReceive && (trf.status === "IN_TRANSIT" || trf.status === "PARTIALLY_RECEIVED") && (
                    <button
                      type="button"
                      onClick={() => openReceiveModal(trf)}
                      className="inline-flex items-center gap-1 rounded bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700"
                    >
                      <PackageCheck size={13} /> Receive
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </Table>
      )}

      <Modal open={createOpen} title="Request Stock Transfer" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <select value={form.fromWarehouseId} onChange={(e) => setForm({ ...form, fromWarehouseId: e.target.value })} required className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm">
            <option value="">From godown</option>
            {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
          <select value={form.toWarehouseId} onChange={(e) => setForm({ ...form, toWarehouseId: e.target.value })} required className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm">
            <option value="">To godown</option>
            {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
          <select value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })} required className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm">
            <option value="">Select product</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.availableQty ?? 0} avail)</option>)}
          </select>
          <Input type="number" min="1" value={form.requestedQty} onChange={(e) => setForm({ ...form, requestedQty: e.target.value })} placeholder="Quantity" required />
          <Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Notes (optional)" />
          <div className="flex justify-end gap-2">
            <Button onClick={() => setCreateOpen(false)} className="bg-slate-200 text-slate-800">Cancel</Button>
            <Button type="submit">Request Transfer</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(receiveTarget)} title={`Receive Transfer — ${receiveTarget?.transferNumber ?? ""}`} onClose={() => setReceiveTarget(null)}>
        <form onSubmit={handleReceive} className="space-y-4">
          {receiveTarget?.items.map((item) => {
            const line = receiveLines[item.id] ?? { receivedQty: "0", discrepancyNote: "" };
            const remaining = Math.max(0, item.dispatchedQty - item.receivedQty);
            return (
              <div key={item.id} className="rounded-lg border border-slate-200 p-3 text-sm space-y-2">
                <p className="font-semibold">{item.productName} (In Transit: {remaining} {item.unit})</p>
                <Input type="number" min="0" max={remaining} value={line.receivedQty} onChange={(e) => setReceiveLines({ ...receiveLines, [item.id]: { ...line, receivedQty: e.target.value } })} placeholder="Received qty" />
                <Input value={line.discrepancyNote} onChange={(e) => setReceiveLines({ ...receiveLines, [item.id]: { ...line, discrepancyNote: e.target.value } })} placeholder="Discrepancy note (optional)" />
              </div>
            );
          })}
          <div className="flex justify-end gap-2">
            <Button onClick={() => setReceiveTarget(null)} className="bg-slate-200 text-slate-800">Cancel</Button>
            <Button type="submit">Confirm Receipt</Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
