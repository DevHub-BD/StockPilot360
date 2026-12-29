"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Pencil, Trash2, Warehouse, Boxes, History, Grid3X3 } from "lucide-react";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import EmptyState from "@/components/ui/EmptyState";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import Skeleton from "@/components/ui/Skeleton";
import Table from "@/components/ui/Table";
import { useAccess } from "@/components/layout/AccessProvider";
import { formatBDT, formatDate } from "@/lib/formatters";
import { formatLoadedCount, shouldShowEmptyState } from "@/lib/load-state";
import { hasPermission } from "@/lib/permissions";
import {
  createBin,
  createWarehouse,
  deleteBin,
  deleteWarehouse,
  listBins,
  listStockBalances,
  listStockLedger,
  listWarehouses,
  updateWarehouse,
  type BinRecord,
  type StockBalanceRecord,
  type StockLedgerRecord,
  type WarehouseRecord,
} from "@/lib/api/warehouses.api";
import { binSchema, warehouseSchema } from "@/lib/validation/warehouse.schema";

const emptyWarehouseForm = {
  name: "",
  code: "",
  address: "",
  status: "ACTIVE" as "ACTIVE" | "INACTIVE",
};

export default function WarehousesWorkspace() {
  const { profile } = useAccess();
  const perms = profile?.permissions ?? [];
  const canManage = hasPermission(perms, "warehouse:manage");
  const canReadStock = hasPermission(perms, "stock:read");

  const [tab, setTab] = useState<"warehouses" | "balances" | "ledger">("warehouses");
  const [warehouses, setWarehouses] = useState<WarehouseRecord[]>([]);
  const [balances, setBalances] = useState<StockBalanceRecord[]>([]);
  const [ledger, setLedger] = useState<StockLedgerRecord[]>([]);
  const [warehouseFilter, setWarehouseFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Warehouse modal
  const [whModalOpen, setWhModalOpen] = useState(false);
  const [editingWh, setEditingWh] = useState<WarehouseRecord | null>(null);
  const [whForm, setWhForm] = useState(emptyWarehouseForm);
  const [whErrors, setWhErrors] = useState<Record<string, string>>({});
  const [savingWh, setSavingWh] = useState(false);

  // Bins modal
  const [binsWarehouse, setBinsWarehouse] = useState<WarehouseRecord | null>(null);
  const [bins, setBins] = useState<BinRecord[]>([]);
  const [binsLoading, setBinsLoading] = useState(false);
  const [binForm, setBinForm] = useState({ code: "", description: "" });
  const [binError, setBinError] = useState("");

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<{
    type: "warehouse" | "bin";
    id: string;
    name: string;
  } | null>(null);

  const fetchWarehouseData = useCallback(async () => {
    const whRes = await listWarehouses();
    if (!canReadStock) {
      return { warehouses: whRes.warehouses, balances: null, ledger: null };
    }
    const [balRes, ledRes] = await Promise.all([
      listStockBalances({ warehouseId: warehouseFilter || undefined }),
      listStockLedger({ warehouseId: warehouseFilter || undefined, limit: 100 }),
    ]);
    return {
      warehouses: whRes.warehouses,
      balances: balRes.balances,
      ledger: ledRes.entries,
    };
  }, [canReadStock, warehouseFilter]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchWarehouseData();
      setWarehouses(data.warehouses);
      if (data.balances) setBalances(data.balances);
      if (data.ledger) setLedger(data.ledger);
      setLoaded(true);
    } catch (cause) {
      setLoaded(false);
      setError(cause instanceof Error ? cause.message : "Failed to load warehouses.");
    } finally {
      setLoading(false);
    }
  }, [fetchWarehouseData]);

  useEffect(() => {
    let active = true;
    fetchWarehouseData()
      .then((data) => {
        if (!active) return;
        setWarehouses(data.warehouses);
        if (data.balances) setBalances(data.balances);
        if (data.ledger) setLedger(data.ledger);
        setLoaded(true);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setLoaded(false);
        setError(cause instanceof Error ? cause.message : "Failed to load warehouses.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchWarehouseData]);

  const openCreateWh = () => {
    setEditingWh(null);
    setWhForm(emptyWarehouseForm);
    setWhErrors({});
    setWhModalOpen(true);
  };

  const openEditWh = (wh: WarehouseRecord) => {
    setEditingWh(wh);
    setWhForm({
      name: wh.name,
      code: wh.code ?? "",
      address: wh.address,
      status: wh.status,
    });
    setWhErrors({});
    setWhModalOpen(true);
  };

  const handleSaveWh = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = warehouseSchema.safeParse(whForm);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        if (issue.path[0]) errs[String(issue.path[0])] = issue.message;
      }
      setWhErrors(errs);
      return;
    }

    setSavingWh(true);
    setWhErrors({});
    setError("");
    setNotice("");
    try {
      if (editingWh) {
        await updateWarehouse(editingWh.id, parsed.data);
        setNotice("Warehouse updated.");
      } else {
        await createWarehouse(parsed.data);
        setNotice("Warehouse created.");
      }
      setWhModalOpen(false);
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save warehouse.");
    } finally {
      setSavingWh(false);
    }
  };

  const openBinsModal = async (wh: WarehouseRecord) => {
    setBinsWarehouse(wh);
    setBins([]);
    setBinForm({ code: "", description: "" });
    setBinError("");
    setBinsLoading(true);
    try {
      const res = await listBins(wh.id);
      setBins(res.bins);
    } catch (cause) {
      setBinError(cause instanceof Error ? cause.message : "Failed to load bins.");
    } finally {
      setBinsLoading(false);
    }
  };

  const handleAddBin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!binsWarehouse) return;
    const parsed = binSchema.safeParse(binForm);
    if (!parsed.success) {
      setBinError(parsed.error.issues[0]?.message ?? "Invalid bin.");
      return;
    }
    setBinError("");
    try {
      await createBin(binsWarehouse.id, parsed.data);
      setBinForm({ code: "", description: "" });
      const res = await listBins(binsWarehouse.id);
      setBins(res.bins);
      await loadData();
    } catch (cause) {
      setBinError(cause instanceof Error ? cause.message : "Could not add bin.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setError("");
    setNotice("");
    try {
      if (deleteTarget.type === "warehouse") {
        await deleteWarehouse(deleteTarget.id);
        setNotice(`Deleted warehouse "${deleteTarget.name}".`);
      } else {
        await deleteBin(deleteTarget.id);
        if (binsWarehouse) {
          const res = await listBins(binsWarehouse.id);
          setBins(res.bins);
        }
        setNotice(`Deleted bin "${deleteTarget.name}".`);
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
          <h1 className="text-2xl font-bold text-slate-900">Warehouses (Godowns) & Stock</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage storage locations, bins, live stock balances, and the append-only stock ledger.
          </p>
        </div>
        {canManage && tab === "warehouses" && (
          <Button onClick={openCreateWh} className="inline-flex items-center gap-2">
            <Plus size={16} /> Add Godown
          </Button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab("warehouses")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${
            tab === "warehouses" ? "border-blue-600 text-blue-600" : "border-transparent text-slate-600"
          }`}
        >
          <Warehouse size={16} /> Godowns{formatLoadedCount(loading, loaded, warehouses.length)}
        </button>
        {canReadStock && (
          <>
            <button
              type="button"
              onClick={() => setTab("balances")}
              className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${
                tab === "balances" ? "border-blue-600 text-blue-600" : "border-transparent text-slate-600"
              }`}
            >
              <Boxes size={16} /> Stock Balances{formatLoadedCount(loading, loaded, balances.length)}
            </button>
            <button
              type="button"
              onClick={() => setTab("ledger")}
              className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${
                tab === "ledger" ? "border-blue-600 text-blue-600" : "border-transparent text-slate-600"
              }`}
            >
              <History size={16} /> Stock Ledger{formatLoadedCount(loading, loaded, ledger.length)}
            </button>
          </>
        )}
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

      {tab === "warehouses" && (loaded || loading) && (
        loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : shouldShowEmptyState(loading, loaded, warehouses.length) ? (
          <EmptyState
            title="No godowns yet"
            description="Add at least two warehouses (e.g., Main Godown & Branch Godown) to enable transfers and receiving."
          />
        ) : (
          <Table
            headers={[
              "Godown",
              "Address",
              "Bins",
              "Available",
              "Reserved / In-Transit",
              "Status",
              ...(canManage ? ["Actions"] : []),
            ]}
          >
            {warehouses.map((wh) => (
              <tr key={wh.id} className="border-t border-slate-100 bg-white">
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-900">{wh.name}</p>
                  {wh.code && <p className="text-xs text-slate-500">{wh.code}</p>}
                </td>
                <td className="px-4 py-3 text-slate-600">{wh.address || "—"}</td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => void openBinsModal(wh)}
                    className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline"
                  >
                    <Grid3X3 size={14} /> {wh.binCount ?? 0} bins
                  </button>
                </td>
                <td className="px-4 py-3 font-semibold text-slate-900">{wh.availableQty ?? 0}</td>
                <td className="px-4 py-3 text-slate-600">
                  {wh.reservedQty ?? 0} / {wh.inTransitQty ?? 0}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      wh.status === "ACTIVE"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {wh.status}
                  </span>
                </td>
                {canManage && (
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditWh(wh)}
                        aria-label={`Edit ${wh.name}`}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ type: "warehouse", id: wh.id, name: wh.name })
                        }
                        aria-label={`Delete ${wh.name}`}
                        className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </Table>
        )
      )}

      {(tab === "balances" || tab === "ledger") && (loaded || loading) && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <select
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All godowns</option>
              {warehouses.map((wh) => (
                <option key={wh.id} value={wh.id}>
                  {wh.name}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <Skeleton className="h-40 w-full" />
          ) : !loaded ? null : tab === "balances" ? (
            shouldShowEmptyState(loading, loaded, balances.length) ? (
              <EmptyState
                title="No stock balances yet"
                description="Receive goods via Procurement (GRN) to populate warehouse stock balances."
              />
            ) : (
              <Table
                headers={["Product", "Godown", "Batch / Expiry", "Available", "Reserved", "In-Transit", "Damaged / Blocked / Exp"]}
              >
                {balances.map((b) => (
                  <tr key={b.id} className="border-t border-slate-100 bg-white">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{b.productName}</p>
                      <p className="text-xs text-slate-500">{b.sku}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{b.warehouseName}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{b.batchNo ?? "Default"}</div>
                      {b.expiryDate && <div>Exp: {formatDate(b.expiryDate)}</div>}
                      {b.batchStatus && b.batchStatus !== "AVAILABLE" && (
                        <span className="font-semibold text-red-600">{b.batchStatus}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{b.availableQty} {b.unit}</td>
                    <td className="px-4 py-3 text-slate-700">{b.reservedQty}</td>
                    <td className="px-4 py-3 text-slate-700">{b.inTransitQty}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {b.damagedQty} / {b.blockedQty} / {b.expiredQty}
                    </td>
                  </tr>
                ))}
              </Table>
            )
          ) : shouldShowEmptyState(loading, loaded, ledger.length) ? (
            <EmptyState
              title="No stock movements yet"
              description="Every receipt, reservation, dispatch, transfer, and adjustment will appear here."
            />
          ) : (
            <Table headers={["Date", "Movement", "Product", "Godown", "Qty", "Unit Cost", "By / Reason"]}>
              {ledger.map((entry) => (
                <tr key={entry.id} className="border-t border-slate-100 bg-white">
                  <td className="px-4 py-3 text-xs text-slate-600">{formatDate(entry.createdAt)}</td>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-800">{entry.movementType}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{entry.productName}</p>
                    <p className="text-xs text-slate-500">{entry.sku}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{entry.warehouseName}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{entry.qty}</td>
                  <td className="px-4 py-3 text-slate-700">
                    {entry.unitCost !== null ? formatBDT(entry.unitCost) : "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>{entry.actorName}</div>
                    {entry.reason && <div className="text-slate-500">{entry.reason}</div>}
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </div>
      )}

      {/* Warehouse Create/Edit Modal */}
      <Modal
        open={whModalOpen}
        title={editingWh ? "Edit Godown" : "Add Godown"}
        onClose={() => setWhModalOpen(false)}
      >
        <form onSubmit={handleSaveWh} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Godown Name</label>
            <Input
              value={whForm.name}
              onChange={(e) => setWhForm({ ...whForm, name: e.target.value })}
              placeholder="Dhaka Main Godown"
              required
            />
            {whErrors.name && <p className="mt-1 text-xs text-red-600">{whErrors.name}</p>}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Code (optional)</label>
            <Input
              value={whForm.code}
              onChange={(e) => setWhForm({ ...whForm, code: e.target.value.toUpperCase() })}
              placeholder="DHK-01"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Address</label>
            <Input
              value={whForm.address}
              onChange={(e) => setWhForm({ ...whForm, address: e.target.value })}
              placeholder="Tejgaon Industrial Area, Dhaka"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Status</label>
            <select
              value={whForm.status}
              onChange={(e) => setWhForm({ ...whForm, status: e.target.value as "ACTIVE" | "INACTIVE" })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm"
            >
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={() => setWhModalOpen(false)} className="bg-slate-200 text-slate-800">
              Cancel
            </Button>
            <Button type="submit" disabled={savingWh}>
              {savingWh ? "Saving..." : editingWh ? "Save Changes" : "Create Godown"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Bins Modal */}
      <Modal
        open={Boolean(binsWarehouse)}
        title={`Bins — ${binsWarehouse?.name ?? ""}`}
        onClose={() => setBinsWarehouse(null)}
      >
        <div className="space-y-4">
          {binError && <p className="rounded bg-red-50 p-2 text-xs text-red-700">{binError}</p>}
          {canManage && (
            <form onSubmit={handleAddBin} className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={binForm.code}
                onChange={(e) => setBinForm({ ...binForm, code: e.target.value.toUpperCase() })}
                placeholder="Bin code (e.g., A-01)"
                className="py-2"
                required
              />
              <Input
                value={binForm.description}
                onChange={(e) => setBinForm({ ...binForm, description: e.target.value })}
                placeholder="Note (optional)"
                className="py-2"
              />
              <Button type="submit">Add</Button>
            </form>
          )}
          <div className="max-h-60 divide-y overflow-y-auto rounded-lg border border-slate-200">
            {binsLoading ? (
              <p className="p-4 text-center text-sm text-slate-500">Loading bins...</p>
            ) : bins.length === 0 ? (
              binError ? null : (
                <p className="p-4 text-center text-sm text-slate-500">No bins configured yet.</p>
              )
            ) : (
              bins.map((b) => (
                <div key={b.id} className="flex items-center justify-between px-3 py-2 text-sm">
                  <div>
                    <span className="font-semibold text-slate-900">{b.code}</span>
                    {b.description && <span className="ml-2 text-slate-500">{b.description}</span>}
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ type: "bin", id: b.id, name: b.code })}
                      className="text-red-600 hover:underline text-xs"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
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
