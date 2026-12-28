"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import EmptyState from "@/components/ui/EmptyState";
import Skeleton from "@/components/ui/Skeleton";
import { getDashboardSummary, type DashboardSummary } from "@/lib/api/dashboard.api";
import { formatBDT, formatDate } from "@/lib/formatters";
import { ROLE_LABELS, isSystemRole } from "@/lib/permissions";

interface KpiCard {
  label: string;
  value: string;
  hint?: string;
}

interface QuickAction {
  label: string;
  href: string;
}

function buildRoleConfig(data: DashboardSummary): {
  title: string;
  subtitle: string;
  kpis: KpiCard[];
  actions: QuickAction[];
} {
  const k = data.kpis;
  const role = data.role;

  switch (role) {
    case "OWNER":
      return {
        title: "Owner Dashboard",
        subtitle: "Full visibility, profit, pending approvals, and team oversight.",
        kpis: [
          { label: "Stock Value (FIFO)", value: formatBDT(k.fifoStockValue ?? 0), hint: `WAC: ${formatBDT(k.wacStockValue ?? 0)}` },
          { label: "Low Stock Items", value: String(k.lowStockItems ?? 0), hint: "At or below min stock" },
          { label: "Expiry Warnings", value: String(k.expiringSoonBatches ?? 0), hint: "Next 30 days / expired" },
          { label: "Dispatched Sales", value: formatBDT(k.totalRevenue ?? 0), hint: `${k.totalOrders ?? 0} total orders` },
          { label: "Gross Profit", value: formatBDT(k.grossProfit ?? 0), hint: `Margin: ${k.marginPercent ?? 0}%` },
          { label: "Outstanding Payable", value: formatBDT(k.outstandingPayable ?? 0), hint: `Paid: ${formatBDT(k.totalPaid ?? 0)}` },
        ],
        actions: [
          { label: "Approve Purchase Orders", href: "/procurement" },
          { label: "Approve Transfers", href: "/transfers" },
          { label: "Invite User", href: "/users" },
          { label: "Finance Report (FIFO / WAC)", href: "/finance" },
        ],
      };

    case "ORG_ADMIN":
      return {
        title: "Org Admin Dashboard",
        subtitle: "Manage users, roles, company settings, and audit history. Business ops hidden.",
        kpis: [
          { label: "Total Users", value: String(k.totalUsers ?? 0) },
          { label: "Active Users", value: String(k.activeUsers ?? 0) },
          { label: "Disabled Users", value: String(k.disabledUsers ?? 0) },
          {
            label: "Plan / Trial",
            value: data.subscription?.plan ?? "TRIAL",
            hint: data.subscription?.trialExpired
              ? "Trial expired — renew to resume business work"
              : data.subscription?.trialDaysLeft !== null &&
                  data.subscription?.trialDaysLeft !== undefined
                ? `${data.subscription.trialDaysLeft} trial day(s) left`
                : data.subscription?.trialEndsAt
                  ? `Trial ends ${formatDate(data.subscription.trialEndsAt)}`
                  : "No trial end date",
          },
          { label: "Active Godowns", value: String(k.warehouseCount), hint: "Usage only" },
        ],
        actions: [
          { label: "Manage Users & Roles", href: "/users" },
          { label: "Company Settings", href: "/settings" },
          { label: "View Audit Log", href: "/audit" },
        ],
      };

    case "INVENTORY_MANAGER":
      return {
        title: "Inventory Manager Dashboard",
        subtitle: "Track product accuracy, low stock, expiring batches, and damaged stock.",
        kpis: [
          { label: "Total Products", value: String(k.totalProducts ?? 0) },
          { label: "Low Stock", value: String(k.lowStockItems ?? 0) },
          { label: "Expiring Soon Batches", value: String(k.expiringSoonBatches ?? 0) },
          { label: "Damaged / Quarantine", value: String(k.damagedOrQuarantineQty ?? 0) },
        ],
        actions: [
          { label: "Manage Products", href: "/products" },
          { label: "Stock Balances", href: "/warehouses" },
          { label: "Expiry & Reorder Alerts", href: "/intelligence" },
        ],
      };

    case "WAREHOUSE_MANAGER":
      return {
        title: "Warehouse Manager Dashboard",
        subtitle: "Oversee godowns, transfers, GRN receiving, and sales dispatch.",
        kpis: [
          { label: "Active Godowns", value: String(k.warehouseCount) },
          { label: "Pending Transfers", value: String(k.pendingTransfers ?? 0) },
          { label: "Pending Dispatches", value: String(k.pendingOrders ?? 0) },
          { label: "Damaged / Quarantine", value: String(k.damagedOrQuarantineQty ?? 0) },
        ],
        actions: [
          { label: "Dispatch / Receive Transfers", href: "/transfers" },
          { label: "Receive GRN", href: "/procurement" },
          { label: "Dispatch Sales Order", href: "/sales" },
          { label: "Warehouses & Bins", href: "/warehouses" },
        ],
      };

    case "PROCUREMENT_OFFICER":
      return {
        title: "Procurement Dashboard",
        subtitle: "Manage suppliers, purchase orders, and GRN entry. Approvals & payments restricted.",
        kpis: [
          { label: "Open POs", value: String(k.openPos ?? 0) },
          { label: "Partially Received POs", value: String(k.partialPos ?? 0) },
          { label: "Outstanding Payable", value: formatBDT(k.outstandingPayable ?? 0) },
          { label: "Low Stock SKUs", value: String(k.lowStockItems ?? 0) },
        ],
        actions: [
          { label: "Add Supplier", href: "/procurement" },
          { label: "Create Purchase Order", href: "/procurement" },
          { label: "Create GRN", href: "/procurement" },
        ],
      };

    case "SALES_MANAGER":
      return {
        title: "Sales Manager Dashboard",
        subtitle: "Create sales orders, reserve stock, and monitor backorders. Dispatch & profit hidden.",
        kpis: [
          { label: "Today's Orders", value: String(k.todayOrders ?? 0) },
          { label: "Pending Orders", value: String(k.pendingOrders ?? 0) },
          { label: "Reserved Stock", value: String(k.reservedStock ?? 0) },
          { label: "Backorder Quantity", value: String(k.backorderQty ?? 0) },
          { label: "Dispatched This Month", value: String(k.dispatchedThisMonth ?? 0) },
        ],
        actions: [
          { label: "Create Sales Order", href: "/sales" },
          { label: "View Available Stock", href: "/warehouses" },
        ],
      };

    case "FINANCE_OFFICER":
      return {
        title: "Finance Officer Dashboard",
        subtitle: "FIFO vs WAC stock valuation, COGS, gross profit, and supplier payables.",
        kpis: [
          { label: "FIFO Stock Value", value: formatBDT(k.fifoStockValue ?? 0), hint: `WAC: ${formatBDT(k.wacStockValue ?? 0)}` },
          { label: "COGS", value: formatBDT(k.totalCogs ?? 0) },
          { label: "Gross Profit & Margin", value: formatBDT(k.grossProfit ?? 0), hint: `${k.marginPercent ?? 0}% margin` },
          { label: "Outstanding Payable", value: formatBDT(k.outstandingPayable ?? 0) },
          { label: "Total Paid", value: formatBDT(k.totalPaid ?? 0) },
        ],
        actions: [
          { label: "View FIFO / WAC Comparison", href: "/finance" },
          { label: "Audit Log", href: "/audit" },
        ],
      };

    default:
      return {
        title: "Viewer / Auditor Dashboard",
        subtitle: "Read-only summary. No create, edit, delete, approve, dispatch, or payment actions.",
        kpis: [
          { label: "Total Products", value: String(k.totalProducts ?? 0) },
          { label: "Active Godowns", value: String(k.warehouseCount) },
          { label: "Low Stock Items", value: String(k.lowStockItems ?? 0) },
          { label: "Sales Orders (count)", value: String(k.totalOrders ?? 0) },
        ],
        actions: [],
      };
  }
}

export default function RoleDashboardHome() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await getDashboardSummary());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to load dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getDashboardSummary()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Failed to load dashboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div role="alert" className="flex items-center justify-between rounded-xl bg-red-50 p-5 text-sm text-red-700">
        <span>{error || "Unable to load your dashboard."}</span>
        <button type="button" onClick={() => void loadData()} className="font-semibold underline">
          Retry
        </button>
      </div>
    );
  }

  const config = buildRoleConfig(data);
  const roleLabel = isSystemRole(data.role) ? ROLE_LABELS[data.role] : data.role;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <span className="inline-block rounded-full bg-[#0E6B6E]/10 px-2.5 py-0.5 text-xs font-semibold text-[#0E6B6E] dark:bg-teal-900/40 dark:text-teal-300">
            {roleLabel}
          </span>
          <h1 className="mt-2 text-2xl font-bold text-[#0B3D66] dark:text-white">
            {config.title}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {config.subtitle}
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {config.kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {kpi.label}
            </p>
            <p className="mt-3 text-2xl font-bold text-[#0B3D66] dark:text-white">
              {kpi.value}
            </p>
            {kpi.hint && (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{kpi.hint}</p>
            )}
          </div>
        ))}
      </div>

      {/* Pending Approvals (Owner only) */}
      {data.pendingApprovals && (
        <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-5 dark:border-amber-900/50 dark:bg-amber-950/20">
          <h2 className="text-sm font-bold text-amber-900 dark:text-amber-300">
            Pending Approvals
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Link
              href="/procurement"
              className="rounded-lg bg-white p-3 text-sm shadow-sm hover:ring-1 hover:ring-[#0B3D66] dark:bg-slate-900"
            >
              <p className="text-slate-500">Purchase Orders</p>
              <p className="text-xl font-bold text-[#0B3D66] dark:text-white">
                {data.pendingApprovals.purchaseOrders}
              </p>
            </Link>
            <Link
              href="/transfers"
              className="rounded-lg bg-white p-3 text-sm shadow-sm hover:ring-1 hover:ring-[#0B3D66] dark:bg-slate-900"
            >
              <p className="text-slate-500">Warehouse Transfers</p>
              <p className="text-xl font-bold text-[#0B3D66] dark:text-white">
                {data.pendingApprovals.transfers}
              </p>
            </Link>
            <div className="rounded-lg bg-white p-3 text-sm shadow-sm dark:bg-slate-900">
              <p className="text-slate-500">Stock Counts</p>
              <p className="text-xl font-bold text-[#0B3D66] dark:text-white">
                {data.pendingApprovals.stockCounts}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Quick Actions (hidden for Viewer) */}
      {config.actions.length > 0 && (
        <section className="flex flex-wrap gap-2">
          {config.actions.map((action) => (
            <Link
              key={action.label}
              href={action.href}
              className="rounded-lg bg-[#0B3D66] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0E6B6E]"
            >
              {action.label}
            </Link>
          ))}
        </section>
      )}

      {/* Warehouse Stock Breakdown (OW, IM, WM, PO, SM, VW) */}
      {data.warehouseStock.length > 0 && data.role !== "ORG_ADMIN" && data.role !== "FINANCE_OFFICER" && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-4 text-base font-semibold text-slate-900 dark:text-white">
            Stock by Warehouse (Available vs Reserved)
          </h2>
          <div className="space-y-3">
            {data.warehouseStock.map((wh) => {
              const total = Math.max(1, wh.availableQty + wh.reservedQty);
              const availPct = Math.round((wh.availableQty / total) * 100);
              return (
                <div key={wh.name}>
                  <div className="mb-1 flex justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-medium">{wh.name}</span>
                    <span>
                      {wh.availableQty} available · {wh.reservedQty} reserved
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-[#0E6B6E]"
                      style={{ width: `${availPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Recent Activity */}
      <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="font-semibold text-slate-900 dark:text-white">Recent Activity</h2>
        </div>
        {data.activities.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="No activity recorded yet"
              description="Actions in this organization will appear here in real time."
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.activities.map((a) => (
              <div key={a.id} className="flex flex-col justify-between gap-2 px-5 py-3.5 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{a.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{a.description}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#0B3D66]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#0B3D66] dark:bg-sky-900/40 dark:text-sky-200">
                    {a.status}
                  </span>
                  <span className="text-xs text-slate-400">{formatDate(a.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
