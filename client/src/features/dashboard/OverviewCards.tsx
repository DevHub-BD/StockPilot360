"use client";

import { useEffect, useState } from "react";
import { Package, ShoppingCart, Banknote, AlertTriangle, Warehouse } from "lucide-react";
import Skeleton from "@/components/ui/Skeleton";
import { getDashboardSummary, type DashboardSummary } from "@/lib/api/dashboard.api";
import { formatBDT } from "@/lib/formatters";

export default function OverviewCards() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getDashboardSummary()
      .then((res) => {
        if (active) setSummary(res);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load KPIs.");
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
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <Skeleton key={item} className="h-32 rounded-xl" />
        ))}
      </div>
    );
  }

  if (error || !summary) {
    return (
      <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
        {error || "Dashboard KPIs are currently unavailable."}
      </p>
    );
  }

  const cards = [
    summary.kpis.totalProducts !== null && {
      title: "Active Products",
      value: summary.kpis.totalProducts.toLocaleString("en-BD"),
      description: "Catalog SKUs",
      Icon: Package,
      accent: "text-blue-600",
    },
    summary.kpis.totalOrders !== null && {
      title: "Sales Orders",
      value: summary.kpis.totalOrders.toLocaleString("en-BD"),
      description: "Active orders",
      Icon: ShoppingCart,
      accent: "text-indigo-600",
    },
    summary.kpis.totalRevenue !== null && {
      title: "Dispatched Revenue",
      value: formatBDT(summary.kpis.totalRevenue),
      description: "BDT (2-decimal rounded)",
      Icon: Banknote,
      accent: "text-emerald-600",
    },
    summary.kpis.lowStockItems !== null && {
      title: "Low Stock Items",
      value: summary.kpis.lowStockItems.toLocaleString("en-BD"),
      description: "At or below min stock",
      Icon: AlertTriangle,
      accent: "text-amber-600",
    },
    summary.kpis.totalRevenue === null && {
      title: "Active Godowns",
      value: summary.kpis.warehouseCount.toLocaleString("en-BD"),
      description: `${summary.kpis.pendingTransfers} pending transfer(s)`,
      Icon: Warehouse,
      accent: "text-slate-700",
    },
  ].filter(Boolean) as Array<{
    title: string;
    value: string;
    description: string;
    Icon: typeof Package;
    accent: string;
  }>;

  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(({ title, value, description, Icon, accent }) => (
        <div
          key={title}
          className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray-500">{title}</p>
            <Icon size={20} className={accent} />
          </div>
          <h2 className="mt-4 text-2xl font-bold text-gray-900">{value}</h2>
          <p className="mt-2 text-xs text-gray-500">{description}</p>
        </div>
      ))}
    </div>
  );
}
