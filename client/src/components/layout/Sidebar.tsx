"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { hasPermission } from "@/lib/permissions";
import { useAccess } from "./AccessProvider";

interface NavItem {
  name: string;
  href: string;
  icon: string;
  permission: string | null;
}

const SA_NAV: NavItem[] = [
  { name: "Platform Dashboard", href: "/platform/dashboard", icon: "🛡️", permission: "platform:organisation_read" },
  { name: "Platform Audit", href: "/platform/audit", icon: "📜", permission: "platform:audit_read" },
];

// Explicit per-role sidebar rules matching Role_Wise_Work_Guide.md
const ROLE_NAV_MAP: Record<string, NavItem[]> = {
  OWNER: [
    { name: "Dashboard", href: "/dashboard", icon: "📊", permission: null },
    { name: "Products", href: "/products", icon: "📦", permission: "product:read" },
    { name: "Warehouses & Stock", href: "/warehouses", icon: "🏭", permission: "warehouse:read" },
    { name: "Transfers", href: "/transfers", icon: "🔄", permission: "transfer:read" },
    { name: "Suppliers & Purchase", href: "/procurement", icon: "🧾", permission: "supplier:read" },
    { name: "Sales", href: "/sales", icon: "🛒", permission: "sales_order:read" },
    { name: "Intelligence", href: "/intelligence", icon: "📈", permission: "intelligence:read" },
    { name: "Finance & Valuation", href: "/finance", icon: "💰", permission: "finance:read" },
    { name: "Reports", href: "/reports", icon: "📑", permission: "report:read" },
    { name: "Users & Roles", href: "/users", icon: "👥", permission: "user:read" },
    { name: "Settings", href: "/settings", icon: "⚙️", permission: "settings:read" },
    { name: "Subscription", href: "/subscription", icon: "💳", permission: "subscription:view" },
    { name: "Audit Log", href: "/audit", icon: "🛡️", permission: "audit:read" },
  ],
  ORG_ADMIN: [
    { name: "Dashboard", href: "/dashboard", icon: "📊", permission: null },
    { name: "Users & Roles", href: "/users", icon: "👥", permission: "user:read" },
    { name: "Settings", href: "/settings", icon: "⚙️", permission: "settings:read" },
    { name: "Subscription", href: "/subscription", icon: "💳", permission: "subscription:view" },
    { name: "Audit Log", href: "/audit", icon: "🛡️", permission: "audit:read" },
  ],
  INVENTORY_MANAGER: [
    { name: "Dashboard", href: "/dashboard", icon: "📊", permission: null },
    { name: "Products", href: "/products", icon: "📦", permission: "product:read" },
    { name: "Stock Balances", href: "/warehouses", icon: "🏭", permission: "warehouse:read" },
    { name: "Expiry & Low Stock", href: "/intelligence", icon: "📈", permission: "intelligence:read" },
    { name: "Reports", href: "/reports", icon: "📑", permission: "report:read" },
  ],
  WAREHOUSE_MANAGER: [
    { name: "Dashboard", href: "/dashboard", icon: "📊", permission: null },
    { name: "Warehouses & Bins", href: "/warehouses", icon: "🏭", permission: "warehouse:read" },
    { name: "Transfers", href: "/transfers", icon: "🔄", permission: "transfer:read" },
    { name: "Receiving (GRN)", href: "/procurement", icon: "🧾", permission: "grn:create" },
    { name: "Dispatch", href: "/sales", icon: "🛒", permission: "dispatch:create" },
  ],
  PROCUREMENT_OFFICER: [
    { name: "Dashboard", href: "/dashboard", icon: "📊", permission: null },
    { name: "Suppliers & PO / GRN", href: "/procurement", icon: "🧾", permission: "supplier:read" },
    { name: "Products (view)", href: "/products", icon: "📦", permission: "product:read" },
    { name: "Stock (view)", href: "/warehouses", icon: "🏭", permission: "warehouse:read" },
  ],
  SALES_MANAGER: [
    { name: "Dashboard", href: "/dashboard", icon: "📊", permission: null },
    { name: "Sales Orders", href: "/sales", icon: "🛒", permission: "sales_order:read" },
    { name: "Available Stock", href: "/warehouses", icon: "🏭", permission: "warehouse:read" },
    { name: "Products (view)", href: "/products", icon: "📦", permission: "product:read" },
  ],
  FINANCE_OFFICER: [
    { name: "Dashboard", href: "/dashboard", icon: "📊", permission: null },
    { name: "Finance (FIFO / WAC)", href: "/finance", icon: "💰", permission: "finance:read" },
    { name: "Supplier Payments", href: "/procurement", icon: "🧾", permission: "supplier:read" },
    { name: "Reports", href: "/reports", icon: "📑", permission: "report:read" },
    { name: "Audit Log", href: "/audit", icon: "🛡️", permission: "audit:read" },
  ],
  VIEWER: [
    { name: "Dashboard", href: "/dashboard", icon: "📊", permission: null },
    { name: "Products (view)", href: "/products", icon: "📦", permission: "product:read" },
    { name: "Stock (view)", href: "/warehouses", icon: "🏭", permission: "warehouse:read" },
    { name: "Reports", href: "/reports", icon: "📑", permission: "report:read" },
    { name: "Audit History", href: "/audit", icon: "🛡️", permission: "audit:read" },
  ],
};

export default function Sidebar({
  mobileOpen = false,
  onClose,
}: {
  mobileOpen?: boolean;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const { profile, loading, error, refresh } = useAccess();
  const isPlatformAdmin =
    profile?.role === "SUPER_ADMIN" && profile.organizationId === null;

  const baseItems = isPlatformAdmin
    ? SA_NAV
    : ROLE_NAV_MAP[profile?.role ?? ""] ?? ROLE_NAV_MAP.VIEWER ?? [];

  const navigation = isPlatformAdmin
    ? baseItems
    : baseItems.filter(
        (item) =>
          profile?.organizationId &&
          (item.permission === null ||
            hasPermission(profile.permissions, item.permission)),
      );

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed left-0 top-0 z-40 flex h-screen w-64 flex-col border-r border-slate-200 bg-white transition-transform dark:border-slate-800 dark:bg-slate-900 lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800">
          <Link
            href={isPlatformAdmin ? "/platform/dashboard" : "/dashboard"}
            onClick={onClose}
            className="flex items-center gap-3"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0B3D66] text-lg font-bold text-white">
              S
            </div>
            <div>
              <h1 className="text-base font-bold text-[#0B3D66] dark:text-white">
                StockPilot 360
              </h1>
              <p className="text-[11px] text-[#0E6B6E] dark:text-teal-400">
                {isPlatformAdmin ? "Platform Admin" : "Inventory SaaS"}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-5">
          <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            {isPlatformAdmin ? "Platform" : "Workspace"}
          </p>
          <nav className="space-y-1">
            {loading && (
              <p className="px-3 text-sm text-slate-500">Loading menu...</p>
            )}
            {error && (
              <div className="px-3 text-sm text-red-600">
                {error}
                <button
                  type="button"
                  onClick={() => void refresh()}
                  className="mt-2 block underline"
                >
                  Retry
                </button>
              </div>
            )}
            {navigation.map((item, idx) => {
              const active = pathname === item.href && idx === navigation.findIndex((n) => n.href === item.href);
              return (
                <Link
                  key={`${item.href}-${item.name}`}
                  href={item.href}
                  onClick={onClose}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    active
                      ? "bg-[#0B3D66] text-white"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  <span>{item.icon}</span>
                  {item.name}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-200 p-4 dark:border-slate-800">
          <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800">
            <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
              {isPlatformAdmin
                ? "Platform Control"
                : profile?.organizationName ?? "StockPilot 360"}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {isPlatformAdmin ? "No tenant data access" : "BDT (৳) · Tenant Isolated"}
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
