"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CalendarClock, ShoppingCart, ShieldAlert } from "lucide-react";
import EmptyState from "@/components/ui/EmptyState";
import Skeleton from "@/components/ui/Skeleton";
import Table from "@/components/ui/Table";
import { getIntelligenceSummary, type IntelligenceSummary } from "@/lib/api/intelligence.api";
import { formatBDT, formatDate } from "@/lib/formatters";

export default function IntelligenceWorkspace() {
  const [data, setData] = useState<IntelligenceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await getIntelligenceSummary());
    } catch (cause) {
      setData(null);
      setError(cause instanceof Error ? cause.message : "Failed to load intelligence alerts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getIntelligenceSummary()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((cause: unknown) => {
        if (active) {
          setData(null);
          setError(cause instanceof Error ? cause.message : "Failed to load intelligence alerts.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Inventory Intelligence</h1>
        <p className="mt-1 text-sm text-slate-500">
          Low-stock alerts, reorder suggestions (<code>max(0, Max − Available − Pending PO)</code>), and 30-day expiry tracking.
        </p>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between rounded-lg bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => void loadData()} className="font-semibold underline">Retry</button>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-24 w-full" />)}
        </div>
      ) : data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-amber-200 bg-white p-5">
              <div className="flex items-center justify-between text-amber-700">
                <span className="text-sm font-medium">Low Stock SKUs</span>
                <AlertTriangle size={18} />
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">{data.counts.lowStockCount}</p>
            </div>
            <div className="rounded-xl border border-blue-200 bg-white p-5">
              <div className="flex items-center justify-between text-blue-700">
                <span className="text-sm font-medium">Need Reorder</span>
                <ShoppingCart size={18} />
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">{data.counts.reorderCount}</p>
            </div>
            <div className="rounded-xl border border-orange-200 bg-white p-5">
              <div className="flex items-center justify-between text-orange-700">
                <span className="text-sm font-medium">Expiring ≤ 30d</span>
                <CalendarClock size={18} />
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">{data.counts.expiringSoonCount}</p>
            </div>
            <div className="rounded-xl border border-red-200 bg-white p-5">
              <div className="flex items-center justify-between text-red-700">
                <span className="text-sm font-medium">Expired Batches</span>
                <ShieldAlert size={18} />
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">{data.counts.expiredCount}</p>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-lg font-semibold text-slate-900">Reorder Suggestions & Low Stock</h2>
            {data.reorderSuggestions.length === 0 ? (
              <EmptyState title="Stock levels are healthy" description="No active products are below minimum stock or require reordering." />
            ) : (
              <Table headers={["Product / SKU", "Available", "Reserved", "Pending PO", "Min / Max", "Suggested Reorder", "Est. Cost"]}>
                {data.reorderSuggestions.map((r) => (
                  <tr key={r.productId} className="border-t border-slate-100 bg-white">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{r.name}</p>
                      <p className="text-xs text-slate-500">{r.sku}</p>
                    </td>
                    <td className={`px-4 py-3 font-semibold ${r.isLowStock ? "text-amber-700" : "text-slate-900"}`}>
                      {r.availableQty} {r.unit}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{r.reservedQty}</td>
                    <td className="px-4 py-3 text-slate-600">{r.pendingPoQty}</td>
                    <td className="px-4 py-3 text-slate-600">{r.minStock} / {r.maxStock}</td>
                    <td className="px-4 py-3 font-bold text-blue-700">{r.reorderQty} {r.unit}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{formatBDT(r.estimatedCost)}</td>
                  </tr>
                ))}
              </Table>
            )}
          </div>

          <div className="space-y-3">
            <h2 className="text-lg font-semibold text-slate-900">Expiry Alerts (Next 30 Days & Expired)</h2>
            {data.expiryAlerts.length === 0 ? (
              <EmptyState title="No expiry alerts" description="No batches are expired or expiring within the next 30 days." />
            ) : (
              <Table headers={["Batch", "Product", "Godown", "Expiry Date", "Days Left", "Available / Expired", "Status"]}>
                {data.expiryAlerts.map((a) => (
                  <tr key={a.batchId} className="border-t border-slate-100 bg-white">
                    <td className="px-4 py-3 font-medium text-slate-900">{a.batchNo}</td>
                    <td className="px-4 py-3">
                      <div>{a.productName}</div>
                      <div className="text-xs text-slate-500">{a.sku}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{a.warehouseName}</td>
                    <td className="px-4 py-3 text-slate-700">{formatDate(a.expiryDate)}</td>
                    <td className={`px-4 py-3 font-semibold ${a.isExpired ? "text-red-600" : "text-orange-600"}`}>
                      {a.isExpired ? "Expired" : `${a.daysRemaining}d`}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{a.availableQty} / {a.expiredQty} {a.unit}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${a.isExpired ? "bg-red-50 text-red-700" : "bg-orange-50 text-orange-700"}`}>
                        {a.isExpired ? "EXPIRED" : a.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </div>
        </>
      ) : null}
    </section>
  );
}
