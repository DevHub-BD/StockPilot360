"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote, Layers, TrendingUp, Wallet } from "lucide-react";
import EmptyState from "@/components/ui/EmptyState";
import Skeleton from "@/components/ui/Skeleton";
import Table from "@/components/ui/Table";
import { getFinanceSummary, type FinanceSummary } from "@/lib/api/finance.api";
import { formatBDT } from "@/lib/formatters";

export default function FinanceWorkspace() {
  const [data, setData] = useState<FinanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await getFinanceSummary());
    } catch (cause) {
      setData(null);
      setError(cause instanceof Error ? cause.message : "Failed to load finance summary.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getFinanceSummary()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((cause: unknown) => {
        if (active) {
          setData(null);
          setError(cause instanceof Error ? cause.message : "Failed to load finance summary.");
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
        <h1 className="text-2xl font-bold text-slate-900">Finance & Valuation</h1>
        <p className="mt-1 text-sm text-slate-500">
          Live FIFO & WAC inventory valuation, COGS, gross profit, and supplier payables in BDT (৳).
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
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28 w-full" />)}
        </div>
      ) : data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-blue-700">
                <span className="text-sm font-medium">FIFO Valuation</span>
                <Layers size={18} />
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">{formatBDT(data.valuation.totalFifoValuation)}</p>
              <p className="mt-1 text-xs text-slate-500">WAC: {formatBDT(data.valuation.totalWacValuation)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-slate-700">
                <span className="text-sm font-medium">Dispatched Revenue</span>
                <Banknote size={18} />
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">{formatBDT(data.profitability.revenue)}</p>
              <p className="mt-1 text-xs text-slate-500">COGS: {formatBDT(data.profitability.cogs)}</p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-white p-5">
              <div className="flex items-center justify-between text-emerald-700">
                <span className="text-sm font-medium">Gross Profit</span>
                <TrendingUp size={18} />
              </div>
              <p className="mt-3 text-2xl font-bold text-emerald-700">{formatBDT(data.profitability.grossProfit)}</p>
              <p className="mt-1 text-xs text-slate-500">Margin: {data.profitability.marginPercent}% ({data.profitability.dispatchedOrders} orders)</p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-white p-5">
              <div className="flex items-center justify-between text-amber-700">
                <span className="text-sm font-medium">Supplier Payables</span>
                <Wallet size={18} />
              </div>
              <p className="mt-3 text-2xl font-bold text-amber-700">{formatBDT(data.payables.totalPayable)}</p>
              <p className="mt-1 text-xs text-slate-500">Paid: {formatBDT(data.payables.totalPaid)}</p>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-lg font-semibold text-slate-900">Product Valuation Breakdown (FIFO vs WAC)</h2>
            {data.products.length === 0 ? (
              <EmptyState title="No valuation data yet" description="Add products and receive goods via GRN to compute FIFO and WAC valuation." />
            ) : (
              <Table headers={["Product / SKU", "Available Qty", "Layer Qty", "WAC Unit Cost", "FIFO Value", "WAC Value"]}>
                {data.products.map((p) => (
                  <tr key={p.productId} className="border-t border-slate-100 bg-white">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{p.name}</p>
                      <p className="text-xs text-slate-500">{p.sku}</p>
                    </td>
                    <td className="px-4 py-3">{p.availableQty} {p.unit}</td>
                    <td className="px-4 py-3 text-slate-600">{p.layerQty}</td>
                    <td className="px-4 py-3">{formatBDT(p.avgUnitCost)}</td>
                    <td className="px-4 py-3 font-semibold text-blue-700">{formatBDT(p.fifoValue)}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{formatBDT(p.wacValue)}</td>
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
