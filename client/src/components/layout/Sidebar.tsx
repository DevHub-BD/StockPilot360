"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { hasPermission } from "@/lib/permissions";
import { useAccess } from "./AccessProvider";

const tenantNavigation = [
  { name: "Overview", href: "/dashboard", icon: "📊", permission: null },
  { name: "Products", href: "/products", icon: "📦", permission: "product:read" },
  { name: "Warehouses", href: "/warehouses", icon: "🏭", permission: "warehouse:read" },
  { name: "Transfers", href: "/transfers", icon: "🔄", permission: "transfer:read" },
  { name: "Procurement", href: "/procurement", icon: "🧾", permission: "supplier:read" },
  { name: "Sales", href: "/sales", icon: "🛒", permission: "sales_order:read" },
  { name: "Intelligence", href: "/intelligence", icon: "📈", permission: "intelligence:read" },
  { name: "Finance", href: "/finance", icon: "💰", permission: "finance:read" },
  { name: "Reports", href: "/reports", icon: "📑", permission: "report:read" },
  { name: "Audit", href: "/audit", icon: "🛡️", permission: "audit:read" },
  { name: "Settings", href: "/settings", icon: "⚙️", permission: "settings:read" },
  { name: "Users & Roles", href: "/users", icon: "👥", permission: "user:read" },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { profile, loading, error, refresh } = useAccess();
  const isPlatformAdmin =
    profile?.role === "SUPER_ADMIN" && profile.organizationId === null;
  const navigation = isPlatformAdmin
    ? [{ name: "Super Admin", href: "/admin", icon: "🛡️", permission: "platform:organisation_read" }]
    : tenantNavigation.filter(
        (item) =>
          profile?.organizationId &&
          (item.permission === null ||
            hasPermission(profile.permissions, item.permission)),
      );

  return (
    <aside className="fixed left-0 top-0 z-40 flex h-screen w-64 flex-col border-r border-gray-200 bg-white">
      <Link href={isPlatformAdmin ? "/admin" : "/"}>
        <div className="flex h-16 items-center gap-3 border-b border-gray-200 px-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-lg font-bold text-white">
            S
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900">StockPilot 360</h1>
            <p className="text-xs text-gray-500">Business Management</p>
          </div>
        </div>
      </Link>

      <div className="flex-1 px-4 py-6">
        <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
          {isPlatformAdmin ? "Platform" : "Workspace"}
        </p>
        <nav className="space-y-1">
          {loading && <p className="px-3 text-sm text-gray-500">Loading permissions...</p>}
          {error && (
            <div className="px-3 text-sm text-red-600">
              {error}
              <button type="button" onClick={() => void refresh()} className="mt-2 block underline">
                Retry
              </button>
            </div>
          )}
          {navigation.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-blue-50 text-blue-700"
                    : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                }`}
              >
                <span>{item.icon}</span>
                {item.name}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-gray-200 p-4">
        <div className="rounded-lg bg-gray-50 p-3">
          <p className="text-sm font-semibold text-gray-800">
            {profile?.organizationName ?? (isPlatformAdmin ? "Platform" : "StockPilot 360")}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            {isPlatformAdmin ? "Platform administration" : "Multi-tenant business platform"}
          </p>
        </div>
      </div>
    </aside>
  );
}
