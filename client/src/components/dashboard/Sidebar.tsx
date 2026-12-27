"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavigationItem = {
  name: string;
  href: string;
  icon: string;
  requiredPermission: string | null;
};

const navigation: NavigationItem[] = [
    {
        name: "Overview",
        href: "/dashboard",
        icon: "📊",
        requiredPermission: null,
    },
];

export default function Sidebar({
  permissionKeys,
}: {
  permissionKeys: readonly string[];
}) {
    const pathname = usePathname();
    const visibleNavigation = navigation.filter(
      (item) =>
        item.requiredPermission === null ||
        permissionKeys.includes(item.requiredPermission),
    );

    return (
        <aside className="fixed left-0 top-0 z-40 flex h-screen w-64 flex-col border-r border-gray-200 bg-white">
            {/* Logo */}
            <Link href="/">
                <div className="flex h-16 items-center gap-3 border-b border-gray-200 px-6">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-lg font-bold text-white">
                        S
                    </div>

                    <div>
                        <h1 className="text-lg font-bold text-gray-900">
                            StockPilot 360
                        </h1>
                        <p className="text-xs text-gray-500">Business Management</p>
                    </div>
                </div>
            </Link>

            {/* Navigation */}
            <div className="flex-1 px-4 py-6">
                <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Workspace
                </p>

                <nav className="space-y-1">
                    {visibleNavigation.map((item) => {
                        const active = pathname === item.href;

                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${active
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

            {/* Bottom */}
            <div className="border-t border-gray-200 p-4">
                <div className="rounded-lg bg-gray-50 p-3">
                    <p className="text-sm font-semibold text-gray-800">
                        StockPilot 360
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                        Multi-tenant business platform
                    </p>
                </div>
            </div>
        </aside>
    );
}