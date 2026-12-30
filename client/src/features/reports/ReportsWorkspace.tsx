"use client";

import { useCallback, useEffect, useState } from "react";
import { BarChart3, Boxes, PackageCheck, PackageMinus, TrendingUp } from "lucide-react";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import Input from "@/components/ui/Input";
import Skeleton from "@/components/ui/Skeleton";
import Table from "@/components/ui/Table";
import { getReportsSummary, type ReportsSummary } from "@/lib/api/reports.api";
import { formatBDT, formatDate } from "@/lib/formatters";
import { resolveReportDateRange, type ReportDateRange } from "@/lib/report-range";

const PRODUCT_BASE_HEADERS = [
  "Product / SKU",
  "On Hand",
  "Reserved",
  "Damaged",
  "Received in Range",
  "Dispatched in Range",
];

const WAREHOUSE_BASE_HEADERS = [
  "Warehouse",
  "On Hand",
  "Reserved",
  "Damaged",
  "Received in Range",
  "Dispatched in Range",
];

const FINANCIAL_HEADERS = [
  "FIFO Value",
  "WAC Value",
  "Revenue",
  "COGS",
  "Gross Profit",
];

function initialRange() {
  return resolveReportDateRange(null, null) ?? { from: "", to: "" };
}

export default function ReportsWorkspace() {
  const [range, setRange] = useState<ReportDateRange>(initialRange);
  const [from, setFrom] = useState(() => range.from);
  const [to, setTo] = useState(() => range.to);
  const [data, setData] = useState<ReportsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async (target: ReportDateRange) => {
    setLoading(true);
    setError("");
    try {
      setData(await getReportsSummary(target));
    } catch (cause) {
      setData(null);
      setError(cause instanceof Error ? cause.message : "Failed to load reports.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getReportsSummary(range)
      .then((result) => {
        if (active) {
          setError("");
          setData(result);
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setData(null);
          setError(cause instanceof Error ? cause.message : "Failed to load reports.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range]);

  const applyRange = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextRange = resolveReportDateRange(from, to);
    if (!nextRange) {
      setError("Select a valid date range (YYYY-MM-DD, up to 365 days).");
      return;
    }
    setError("");
    if (nextRange.from === range.from && nextRange.to === range.to) {
      void loadData(nextRange);
      return;
    }
    setLoading(true);
    setRange(nextRange);
  };

  const resetRange = () => {
    const nextRange = initialRange();
    setFrom(nextRange.from);
    setTo(nextRange.to);
    setError("");
    if (nextRange.from === range.from && nextRange.to === range.to) {
      void loadData(nextRange);
      return;
    }
    setLoading(true);
    setRange(nextRange);
  };

  const productHeaders = data?.canViewFinancials
    ? [...PRODUCT_BASE_HEADERS, ...FINANCIAL_HEADERS]
    : PRODUCT_BASE_HEADERS;
  const warehouseHeaders = data?.canViewFinancials
    ? [...WAREHOUSE_BASE_HEADERS, ...FINANCIAL_HEADERS]
    : WAREHOUSE_BASE_HEADERS;

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Reports</h1>
        <p className="mt-1 text-sm text-slate-500">
          Product-wise and warehouse-wise stock movement, valuation, and financial performance reports in BDT (৳).
        </p>
      </div>

      <form
        onSubmit={applyRange}
        className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:flex-wrap sm:items-end"
      >
        <div className="w-full sm:w-44">
          <label htmlFor="report-from" className="mb-1 block text-sm font-medium text-slate-700">
            From
          </label>
          <Input
            id="report-from"
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => setFrom(event.target.value)}
          />
        </div>
        <div className="w-full sm:w-44">
          <label htmlFor="report-to" className="mb-1 block text-sm font-medium text-slate-700">
            To
          </label>
          <Input
            id="report-to"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => setTo(event.target.value)}
          />
        </div>
        <div className="flex gap-2">
          <Button type="submit" disabled={loading}>
            {loading ? "Loading..." : "Apply Filters"}
          </Button>
          <button
            type="button"
            onClick={resetRange}
            className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Last 30 days
          </button>
        </div>
        {data && !loading && (
          <p className="text-xs text-slate-500 sm:ml-auto sm:text-right">
            Showing {data.range.from} to {data.range.to}
            <br />
            Generated {formatDate(data.generatedAt)}
          </p>
        )}
      </form>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>
          {!loading && (
            <button type="button" onClick={() => void loadData(range)} className="font-semibold underline">
              Retry
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((index) => (
              <Skeleton key={index} className="h-28 w-full" />
            ))}
          </div>
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      ) : data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-blue-700">
                <span className="text-sm font-medium">Stock on Hand</span>
                <Boxes size={18} />
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">{data.totals.availableQty}</p>
              <p className="mt-1 text-xs text-slate-500">
                Reserved: {data.products.reduce((sum, product) => sum + product.reservedQty, 0)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-emerald-700">
                <span className="text-sm font-medium">Received in Range</span>
                <PackageCheck size={18} />
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">{data.totals.receivedQty}</p>
              <p className="mt-1 text-xs text-slate-500">{data.range.from} to {data.range.to}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-amber-700">
                <span className="text-sm font-medium">Dispatched in Range</span>
                <PackageMinus size={18} />
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">{data.totals.dispatchedQty}</p>
              <p className="mt-1 text-xs text-slate-500">Fulfilled sales quantity</p>
            </div>
            {data.canViewFinancials ? (
              <div className="rounded-xl border border-emerald-200 bg-white p-5">
                <div className="flex items-center justify-between text-emerald-700">
                  <span className="text-sm font-medium">Gross Profit</span>
                  <TrendingUp size={18} />
                </div>
                <p className="mt-3 text-2xl font-bold text-emerald-700">
                  {formatBDT(data.totals.grossProfit ?? 0)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Revenue: {formatBDT(data.totals.revenue ?? 0)} · COGS: {formatBDT(data.totals.cogs ?? 0)}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between text-slate-700">
                  <span className="text-sm font-medium">Warehouses</span>
                  <BarChart3 size={18} />
                </div>
                <p className="mt-3 text-2xl font-bold text-slate-900">{data.warehouses.length}</p>
                <p className="mt-1 text-xs text-slate-500">Included in warehouse-wise report</p>
              </div>
            )}
          </div>

          {data.canViewFinancials && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-sm font-medium text-slate-500">Stock Valuation (FIFO)</p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {formatBDT(data.totals.fifoValue ?? 0)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  WAC valuation: {formatBDT(data.totals.wacValue ?? 0)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-sm font-medium text-slate-500">Dispatched Revenue / COGS</p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {formatBDT(data.totals.revenue ?? 0)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  COGS: {formatBDT(data.totals.cogs ?? 0)}
                </p>
              </div>
            </div>
          )}

          <div className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Product-wise Report</h2>
              <p className="text-xs text-slate-500">
                Current stock snapshot is combined with receipts, dispatches, and sales updated in the selected range.
              </p>
            </div>
            {data.products.length === 0 ? (
              <EmptyState
                title="No product report data yet"
                description="Add products and record stock receipts or sales to generate product-wise reports."
              />
            ) : (
              <Table headers={productHeaders}>
                {data.products.map((product) => (
                  <tr key={product.productId} className="border-t border-slate-100 bg-white">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{product.productName}</p>
                      <p className="text-xs text-slate-500">{product.sku}</p>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {product.availableQty} {product.unit}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{product.reservedQty}</td>
                    <td className="px-4 py-3 text-slate-600">{product.damagedQty}</td>
                    <td className="px-4 py-3 text-slate-700">{product.receivedQty}</td>
                    <td className="px-4 py-3 text-slate-700">{product.dispatchedQty}</td>
                    {data.canViewFinancials && (
                      <>
                        <td className="px-4 py-3">{formatBDT(product.fifoValue ?? 0)}</td>
                        <td className="px-4 py-3">{formatBDT(product.wacValue ?? 0)}</td>
                        <td className="px-4 py-3">{formatBDT(product.revenue ?? 0)}</td>
                        <td className="px-4 py-3">{formatBDT(product.cogs ?? 0)}</td>
                        <td className="px-4 py-3 font-semibold text-emerald-700">
                          {formatBDT(product.grossProfit ?? 0)}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </Table>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Warehouse-wise Report</h2>
              <p className="text-xs text-slate-500">
                Stock distribution, movement, and warehouse-attributed sales for the selected range.
              </p>
            </div>
            {data.warehouses.length === 0 ? (
              <EmptyState
                title="No warehouse report data yet"
                description="Create a warehouse to see warehouse-wise stock and movement reports."
              />
            ) : (
              <Table headers={warehouseHeaders}>
                {data.warehouses.map((warehouse) => (
                  <tr key={warehouse.warehouseId} className="border-t border-slate-100 bg-white">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{warehouse.warehouseName}</p>
                      {warehouse.code && <p className="text-xs text-slate-500">{warehouse.code}</p>}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{warehouse.availableQty}</td>
                    <td className="px-4 py-3 text-slate-600">{warehouse.reservedQty}</td>
                    <td className="px-4 py-3 text-slate-600">{warehouse.damagedQty}</td>
                    <td className="px-4 py-3 text-slate-700">{warehouse.receivedQty}</td>
                    <td className="px-4 py-3 text-slate-700">{warehouse.dispatchedQty}</td>
                    {data.canViewFinancials && (
                      <>
                        <td className="px-4 py-3">{formatBDT(warehouse.fifoValue ?? 0)}</td>
                        <td className="px-4 py-3">{formatBDT(warehouse.wacValue ?? 0)}</td>
                        <td className="px-4 py-3">{formatBDT(warehouse.revenue ?? 0)}</td>
                        <td className="px-4 py-3">{formatBDT(warehouse.cogs ?? 0)}</td>
                        <td className="px-4 py-3 font-semibold text-emerald-700">
                          {formatBDT(warehouse.grossProfit ?? 0)}
                        </td>
                      </>
                    )}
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
