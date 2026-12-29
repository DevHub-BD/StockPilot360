"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, CheckCircle2, PackageCheck, CreditCard, Truck, FileText, Trash2 } from "lucide-react";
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
  approvePurchaseOrder,
  createPurchaseOrder,
  createSupplier,
  createSupplierPayment,
  deleteSupplier,
  listGrns,
  listPurchaseOrders,
  listSupplierPayments,
  listSuppliers,
  receiveGrn,
  type GrnRecord,
  type PurchaseOrderRecord,
  type SupplierPaymentRecord,
  type SupplierRecord,
} from "@/lib/api/procurement.api";
import { formatBDT, formatDate } from "@/lib/formatters";
import { formatLoadedCount, shouldShowEmptyState } from "@/lib/load-state";
import { hasPermission } from "@/lib/permissions";

export default function ProcurementWorkspace() {
  const { profile } = useAccess();
  const perms = profile?.permissions ?? [];
  const canManageSuppliers = hasPermission(perms, "supplier:manage");
  const canCreatePo = hasPermission(perms, "purchase_order:create");
  const canApprovePo = hasPermission(perms, "purchase_order:approve");
  const canReceiveGrn = hasPermission(perms, "grn:create");
  const canPaySupplier = hasPermission(perms, "supplier_payment:create");
  const canReadPo = hasPermission(perms, "purchase_order:read");

  const [tab, setTab] = useState<"suppliers" | "pos" | "grns" | "payments">("pos");
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [pos, setPos] = useState<PurchaseOrderRecord[]>([]);
  const [grns, setGrns] = useState<GrnRecord[]>([]);
  const [payments, setPayments] = useState<SupplierPaymentRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Supplier modal
  const [supModalOpen, setSupModalOpen] = useState(false);
  const [supForm, setSupForm] = useState({ name: "", phone: "", email: "", address: "" });

  // PO modal
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poForm, setPoForm] = useState({ supplierId: "", productId: "", orderedQty: "10", unitCost: "100", notes: "" });

  // GRN modal
  const [grnPo, setGrnPo] = useState<PurchaseOrderRecord | null>(null);
  const [grnWarehouseId, setGrnWarehouseId] = useState("");
  const [grnLines, setGrnLines] = useState<Record<string, { receivedQty: string; damagedQty: string; batchNo: string; expiryDate: string }>>({});

  // Payment modal
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payForm, setPayForm] = useState({ supplierId: "", purchaseOrderId: "", amount: "", method: "BANK", reference: "" });

  // Delete supplier confirm
  const [deleteTarget, setDeleteTarget] = useState<SupplierRecord | null>(null);

  const fetchAll = useCallback(async () => {
    const [supRes, payRes, prodRes, whRes] = await Promise.all([
      listSuppliers(),
      listSupplierPayments(),
      listProducts({ pageSize: 100 }),
      listWarehouses(),
    ]);
    let poList: PurchaseOrderRecord[] = [];
    let grnList: GrnRecord[] = [];
    if (canReadPo) {
      const [poRes, grnRes] = await Promise.all([listPurchaseOrders(), listGrns()]);
      poList = poRes.purchaseOrders;
      grnList = grnRes.grns;
    }
    return {
      suppliers: supRes.suppliers,
      payments: payRes.payments,
      products: prodRes.products,
      warehouses: whRes.warehouses,
      pos: poList,
      grns: grnList,
    };
  }, [canReadPo]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchAll();
      setSuppliers(data.suppliers);
      setPayments(data.payments);
      setProducts(data.products);
      setWarehouses(data.warehouses);
      setPos(data.pos);
      setGrns(data.grns);
      setLoaded(true);
    } catch (cause) {
      setLoaded(false);
      setError(cause instanceof Error ? cause.message : "Failed to load procurement data.");
    } finally {
      setLoading(false);
    }
  }, [fetchAll]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((data) => {
        if (!active) return;
        setSuppliers(data.suppliers);
        setPayments(data.payments);
        setProducts(data.products);
        setWarehouses(data.warehouses);
        setPos(data.pos);
        setGrns(data.grns);
        setLoaded(true);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setLoaded(false);
        setError(cause instanceof Error ? cause.message : "Failed to load procurement data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAll]);

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await createSupplier(supForm);
      setSupModalOpen(false);
      setSupForm({ name: "", phone: "", email: "", address: "" });
      setNotice("Supplier created.");
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create supplier.");
    }
  };

  const handleDeleteSupplier = async () => {
    if (!deleteTarget) return;
    setError("");
    setNotice("");
    try {
      await deleteSupplier(deleteTarget.id);
      setDeleteTarget(null);
      setNotice("Supplier deleted.");
      await loadData();
    } catch (cause) {
      setDeleteTarget(null);
      setError(cause instanceof Error ? cause.message : "Could not delete supplier.");
    }
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const created = await createPurchaseOrder({
        supplierId: poForm.supplierId,
        notes: poForm.notes || undefined,
        items: [
          {
            productId: poForm.productId,
            orderedQty: Number(poForm.orderedQty),
            unitCost: Number(poForm.unitCost),
          },
        ],
      });
      setPoModalOpen(false);
      setPoForm({ supplierId: "", productId: "", orderedQty: "10", unitCost: "100", notes: "" });
      setNotice(`Purchase order ${created.poNumber} created (${formatBDT(created.totalAmount)}).`);
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create purchase order.");
    }
  };

  const handleApprovePo = async (po: PurchaseOrderRecord) => {
    setError("");
    setNotice("");
    try {
      await approvePurchaseOrder(po.id);
      setNotice(`Purchase order ${po.poNumber} approved.`);
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not approve PO.");
    }
  };

  const openGrnModal = (po: PurchaseOrderRecord) => {
    setGrnPo(po);
    setGrnWarehouseId(warehouses[0]?.id ?? "");
    const initial: Record<string, { receivedQty: string; damagedQty: string; batchNo: string; expiryDate: string }> = {};
    for (const item of po.items) {
      const remaining = Math.max(0, item.orderedQty - item.receivedQty);
      initial[item.id] = { receivedQty: String(remaining), damagedQty: "0", batchNo: "", expiryDate: "" };
    }
    setGrnLines(initial);
  };

  const handleReceiveGrn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grnPo) return;
    setError("");
    setNotice("");
    try {
      const items = grnPo.items.map((item) => {
        const line = grnLines[item.id];
        return {
          purchaseOrderItemId: item.id,
          receivedQty: Number(line?.receivedQty ?? 0),
          damagedQty: Number(line?.damagedQty ?? 0),
          batchNo: line?.batchNo || undefined,
          expiryDate: line?.expiryDate || undefined,
          unitCost: item.unitCost,
        };
      });
      const res = await receiveGrn({
        purchaseOrderId: grnPo.id,
        warehouseId: grnWarehouseId,
        items,
      });
      setGrnPo(null);
      setNotice(`GRN ${res.grnNumber} received. PO status: ${res.purchaseOrderStatus}.`);
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not receive GRN.");
    }
  };

  const handleCreatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await createSupplierPayment({
        supplierId: payForm.supplierId,
        purchaseOrderId: payForm.purchaseOrderId || undefined,
        amount: Number(payForm.amount),
        method: payForm.method,
        reference: payForm.reference || undefined,
      });
      setPayModalOpen(false);
      setPayForm({ supplierId: "", purchaseOrderId: "", amount: "", method: "BANK", reference: "" });
      setNotice("Supplier payment recorded.");
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not record payment.");
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Procurement</h1>
          <p className="mt-1 text-sm text-slate-500">
            Suppliers, purchase orders, partial GRN receiving, and supplier payments in BDT (৳).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManageSuppliers && tab === "suppliers" && (
            <Button onClick={() => setSupModalOpen(true)} className="inline-flex items-center gap-2">
              <Plus size={16} /> Add Supplier
            </Button>
          )}
          {canCreatePo && tab === "pos" && (
            <Button onClick={() => setPoModalOpen(true)} className="inline-flex items-center gap-2">
              <Plus size={16} /> New PO
            </Button>
          )}
          {canPaySupplier && tab === "payments" && (
            <Button onClick={() => setPayModalOpen(true)} className="inline-flex items-center gap-2">
              <Plus size={16} /> Record Payment
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200">
        {canReadPo && (
          <button
            type="button"
            onClick={() => setTab("pos")}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${tab === "pos" ? "border-blue-600 text-blue-600" : "border-transparent text-slate-600"}`}
          >
            <FileText size={16} /> Purchase Orders{formatLoadedCount(loading, loaded, pos.length)}
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab("suppliers")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${tab === "suppliers" ? "border-blue-600 text-blue-600" : "border-transparent text-slate-600"}`}
        >
          <Truck size={16} /> Suppliers{formatLoadedCount(loading, loaded, suppliers.length)}
        </button>
        {canReadPo && (
          <button
            type="button"
            onClick={() => setTab("grns")}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${tab === "grns" ? "border-blue-600 text-blue-600" : "border-transparent text-slate-600"}`}
          >
            <PackageCheck size={16} /> GRNs{formatLoadedCount(loading, loaded, grns.length)}
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab("payments")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${tab === "payments" ? "border-blue-600 text-blue-600" : "border-transparent text-slate-600"}`}
        >
          <CreditCard size={16} /> Payments{formatLoadedCount(loading, loaded, payments.length)}
        </button>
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
      ) : !loaded ? null : tab === "suppliers" ? (
        shouldShowEmptyState(loading, loaded, suppliers.length) ? (
          <EmptyState title="No suppliers yet" description="Add suppliers before creating purchase orders." />
        ) : (
          <Table headers={["Supplier", "Contact", "Ordered", "Paid", "Due", ...(canManageSuppliers ? ["Actions"] : [])]}>
            {suppliers.map((s) => {
              const due = Math.max(0, (s.totalOrdered ?? 0) - (s.totalPaid ?? 0));
              return (
                <tr key={s.id} className="border-t border-slate-100 bg-white">
                  <td className="px-4 py-3 font-medium text-slate-900">{s.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>{s.phone ?? "—"}</div>
                    <div>{s.email ?? ""}</div>
                  </td>
                  <td className="px-4 py-3">{formatBDT(s.totalOrdered ?? 0)}</td>
                  <td className="px-4 py-3 text-emerald-700">{formatBDT(s.totalPaid ?? 0)}</td>
                  <td className="px-4 py-3 font-semibold text-amber-700">{formatBDT(due)}</td>
                  {canManageSuppliers && (
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(s)}
                        aria-label={`Delete ${s.name}`}
                        className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </Table>
        )
      ) : tab === "pos" ? (
        shouldShowEmptyState(loading, loaded, pos.length) ? (
          <EmptyState title="No purchase orders yet" description="Create a PO, approve it, and receive stock via GRN." />
        ) : (
          <Table headers={["PO #", "Supplier", "Items", "Total", "Status", "Actions"]}>
            {pos.map((po) => (
              <tr key={po.id} className="border-t border-slate-100 bg-white">
                <td className="px-4 py-3">
                  <p className="font-semibold text-slate-900">{po.poNumber}</p>
                  <p className="text-xs text-slate-500">{formatDate(po.createdAt)}</p>
                </td>
                <td className="px-4 py-3">{po.supplierName}</td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {po.items.map((i) => (
                    <div key={i.id}>
                      {i.productName}: {i.receivedQty}/{i.orderedQty} {i.unit} @ {formatBDT(i.unitCost)}
                    </div>
                  ))}
                </td>
                <td className="px-4 py-3 font-semibold">{formatBDT(po.totalAmount)}</td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">{po.status}</span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-2">
                    {canApprovePo && (po.status === "DRAFT" || po.status === "PENDING_APPROVAL") && (
                      <button
                        type="button"
                        onClick={() => void handleApprovePo(po)}
                        className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                      >
                        <CheckCircle2 size={13} /> Approve
                      </button>
                    )}
                    {canReceiveGrn && (po.status === "APPROVED" || po.status === "PARTIALLY_RECEIVED") && (
                      <button
                        type="button"
                        onClick={() => openGrnModal(po)}
                        className="inline-flex items-center gap-1 rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        <PackageCheck size={13} /> Receive GRN
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        )
      ) : tab === "grns" ? (
        shouldShowEmptyState(loading, loaded, grns.length) ? (
          <EmptyState title="No goods received yet" description="Approved purchase orders can be partially or fully received." />
        ) : (
          <Table headers={["GRN #", "PO #", "Godown", "Good Qty", "Damaged", "Received By", "Date"]}>
            {grns.map((g) => (
              <tr key={g.id} className="border-t border-slate-100 bg-white">
                <td className="px-4 py-3 font-semibold text-slate-900">{g.grnNumber}</td>
                <td className="px-4 py-3">{g.poNumber}</td>
                <td className="px-4 py-3">{g.warehouseName}</td>
                <td className="px-4 py-3 font-semibold text-emerald-700">{g.totalReceived}</td>
                <td className="px-4 py-3 text-red-600">{g.totalDamaged}</td>
                <td className="px-4 py-3 text-slate-600">{g.receivedByName}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{formatDate(g.receivedAt)}</td>
              </tr>
            ))}
          </Table>
        )
      ) : shouldShowEmptyState(loading, loaded, payments.length) ? (
        <EmptyState title="No payments recorded" description="Record manual supplier payments here." />
      ) : (
        <Table headers={["Date", "Supplier", "PO #", "Amount", "Method", "Reference", "By"]}>
          {payments.map((p) => (
            <tr key={p.id} className="border-t border-slate-100 bg-white">
              <td className="px-4 py-3 text-xs text-slate-600">{formatDate(p.paidAt)}</td>
              <td className="px-4 py-3 font-medium">{p.supplierName}</td>
              <td className="px-4 py-3 text-slate-600">{p.poNumber ?? "—"}</td>
              <td className="px-4 py-3 font-semibold text-slate-900">{formatBDT(p.amount)}</td>
              <td className="px-4 py-3">{p.method}</td>
              <td className="px-4 py-3 text-slate-600">{p.reference ?? "—"}</td>
              <td className="px-4 py-3 text-slate-600">{p.recordedByName}</td>
            </tr>
          ))}
        </Table>
      )}

      {/* Supplier Modal */}
      <Modal open={supModalOpen} title="Add Supplier" onClose={() => setSupModalOpen(false)}>
        <form onSubmit={handleCreateSupplier} className="space-y-4">
          <Input value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} placeholder="Supplier name" required />
          <Input value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} placeholder="Phone" />
          <Input type="email" value={supForm.email} onChange={(e) => setSupForm({ ...supForm, email: e.target.value })} placeholder="Email" />
          <Input value={supForm.address} onChange={(e) => setSupForm({ ...supForm, address: e.target.value })} placeholder="Address" />
          <div className="flex justify-end gap-2">
            <Button onClick={() => setSupModalOpen(false)} className="bg-slate-200 text-slate-800">Cancel</Button>
            <Button type="submit">Save Supplier</Button>
          </div>
        </form>
      </Modal>

      {/* PO Modal */}
      <Modal open={poModalOpen} title="New Purchase Order" onClose={() => setPoModalOpen(false)}>
        <form onSubmit={handleCreatePo} className="space-y-4">
          <select value={poForm.supplierId} onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })} required className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm">
            <option value="">Select supplier</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select value={poForm.productId} onChange={(e) => setPoForm({ ...poForm, productId: e.target.value })} required className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm">
            <option value="">Select product</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <Input type="number" min="1" value={poForm.orderedQty} onChange={(e) => setPoForm({ ...poForm, orderedQty: e.target.value })} placeholder="Quantity" required />
            <Input type="number" min="0" step="0.01" value={poForm.unitCost} onChange={(e) => setPoForm({ ...poForm, unitCost: e.target.value })} placeholder="Unit cost (৳)" required />
          </div>
          <Input value={poForm.notes} onChange={(e) => setPoForm({ ...poForm, notes: e.target.value })} placeholder="Notes (optional)" />
          <div className="flex justify-end gap-2">
            <Button onClick={() => setPoModalOpen(false)} className="bg-slate-200 text-slate-800">Cancel</Button>
            <Button type="submit">Create PO</Button>
          </div>
        </form>
      </Modal>

      {/* GRN Receive Modal */}
      <Modal open={Boolean(grnPo)} title={`Receive GRN — ${grnPo?.poNumber ?? ""}`} onClose={() => setGrnPo(null)}>
        <form onSubmit={handleReceiveGrn} className="space-y-4">
          <select value={grnWarehouseId} onChange={(e) => setGrnWarehouseId(e.target.value)} required className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm">
            <option value="">Select receiving godown</option>
            {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
          <div className="space-y-3">
            {grnPo?.items.map((item) => {
              const line = grnLines[item.id] ?? { receivedQty: "0", damagedQty: "0", batchNo: "", expiryDate: "" };
              const remaining = item.orderedQty - item.receivedQty;
              return (
                <div key={item.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                  <p className="font-semibold">{item.productName} (Remaining: {remaining} {item.unit})</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <Input type="number" min="0" max={remaining} value={line.receivedQty} onChange={(e) => setGrnLines({ ...grnLines, [item.id]: { ...line, receivedQty: e.target.value } })} placeholder="Good qty" />
                    <Input type="number" min="0" max={remaining} value={line.damagedQty} onChange={(e) => setGrnLines({ ...grnLines, [item.id]: { ...line, damagedQty: e.target.value } })} placeholder="Damaged qty" />
                    <Input value={line.batchNo} onChange={(e) => setGrnLines({ ...grnLines, [item.id]: { ...line, batchNo: e.target.value } })} placeholder="Batch no." />
                    <Input type="date" value={line.expiryDate} onChange={(e) => setGrnLines({ ...grnLines, [item.id]: { ...line, expiryDate: e.target.value } })} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setGrnPo(null)} className="bg-slate-200 text-slate-800">Cancel</Button>
            <Button type="submit">Confirm Receipt</Button>
          </div>
        </form>
      </Modal>

      {/* Payment Modal */}
      <Modal open={payModalOpen} title="Record Supplier Payment" onClose={() => setPayModalOpen(false)}>
        <form onSubmit={handleCreatePayment} className="space-y-4">
          <select value={payForm.supplierId} onChange={(e) => setPayForm({ ...payForm, supplierId: e.target.value })} required className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm">
            <option value="">Select supplier</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select value={payForm.purchaseOrderId} onChange={(e) => setPayForm({ ...payForm, purchaseOrderId: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm">
            <option value="">General payment (optional PO)</option>
            {pos.filter((po) => !payForm.supplierId || po.supplierId === payForm.supplierId).map((po) => (
              <option key={po.id} value={po.id}>{po.poNumber} — {formatBDT(po.totalAmount)}</option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <Input type="number" min="0.01" step="0.01" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} placeholder="Amount (৳)" required />
            <select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm">
              <option value="BANK">Bank Transfer</option>
              <option value="CASH">Cash</option>
              <option value="CHECK">Cheque</option>
              <option value="MFS">MFS (Manual)</option>
            </select>
          </div>
          <Input value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} placeholder="Reference / txn ID (optional)" />
          <div className="flex justify-end gap-2">
            <Button onClick={() => setPayModalOpen(false)} className="bg-slate-200 text-slate-800">Cancel</Button>
            <Button type="submit">Record Payment</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete supplier?"
        description={`Delete "${deleteTarget?.name ?? ""}"? Suppliers with orders or payments cannot be deleted.`}
        confirmLabel="Delete"
        onConfirm={() => void handleDeleteSupplier()}
        onClose={() => setDeleteTarget(null)}
      />
    </section>
  );
}
