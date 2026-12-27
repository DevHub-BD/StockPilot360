"use client";

import { overviewStats } from "@/lib/dashboard";
import { hasPermission } from "@/lib/permissions";
import { useAccess } from "@/components/layout/AccessProvider";
import Skeleton from "@/components/ui/Skeleton";

export default function OverviewCards() {
  const { profile, loading } = useAccess();
  if (loading || !profile) {
    return (
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <Skeleton key={item} className="h-36 rounded-xl" />
        ))}
      </div>
    );
  }

  const requiredPermission: Record<string, string> = {
    "Total Products": "product:read",
    "Total Orders": "sales_order:read",
    "Total Revenue": "finance:read",
    "Low Stock Items": "stock:read",
  };
  const visibleStats = overviewStats.filter((stat) =>
    hasPermission(profile.permissions, requiredPermission[stat.title] ?? []),
  );

  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
      {visibleStats.map((stat) => (
        <div
          key={stat.title}
          className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray-500">
              {stat.title}
            </p>

            <span className="text-2xl">{stat.icon}</span>
          </div>

          <h2 className="mt-4 text-2xl font-bold text-gray-900">
            {stat.value}
          </h2>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-green-50 px-2 py-1 text-xs font-semibold text-green-700">
              {stat.change}
            </span>

            <span className="text-xs text-gray-500">
              {stat.description}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}