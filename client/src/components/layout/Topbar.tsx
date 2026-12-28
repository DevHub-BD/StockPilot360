"use client";

import { Menu, Bell, LogOut } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { ROLE_LABELS, hasPermission, isSystemRole } from "@/lib/permissions";
import { useAccess } from "./AccessProvider";
import ThemeToggle from "./ThemeToggle";

export default function Topbar({ onMenuClick }: { onMenuClick?: () => void }) {
  const router = useRouter();
  const { profile } = useAccess();
  const isPlatformAdmin =
    profile?.role === "SUPER_ADMIN" && profile.organizationId === null;
  const canSeeAlerts =
    !isPlatformAdmin && hasPermission(profile?.permissions ?? [], "intelligence:read");

  const handleLogout = async () => {
    await authClient.signOut();
    router.push("/login");
    router.refresh();
  };

  const roleLabel =
    profile && isSystemRole(profile.role)
      ? ROLE_LABELS[profile.role]
      : profile?.role ?? "Member";

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
        >
          <Menu size={20} />
        </button>
        <div>
          {!isPlatformAdmin ? (
            <>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                Organization
              </p>
              <h2 className="text-sm font-bold text-[#0B3D66] dark:text-white sm:text-base">
                {profile?.organizationName ?? "Your workspace"}
              </h2>
            </>
          ) : (
            <h2 className="text-sm font-bold text-[#0B3D66] dark:text-white sm:text-base">
              Platform Administration
            </h2>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        {canSeeAlerts && (
          <Link
            href="/intelligence"
            aria-label="Low stock and expiry alerts"
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Bell size={18} />
          </Link>
        )}

        <ThemeToggle />

        <div className="hidden items-center gap-2.5 sm:flex">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0E6B6E]/15 font-bold text-[#0E6B6E] dark:bg-[#0E6B6E]/30 dark:text-teal-300">
            {profile?.name?.slice(0, 1).toUpperCase() ?? "U"}
          </div>
          <div>
            <p className="text-sm font-semibold leading-tight text-slate-800 dark:text-slate-100">
              {profile?.name ?? "User"}
            </p>
            <span className="inline-block rounded bg-[#0B3D66]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#0B3D66] dark:bg-sky-900/40 dark:text-sky-200">
              {roleLabel}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-100 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950 sm:text-sm"
        >
          <LogOut size={15} />
          <span className="hidden sm:inline">Logout</span>
        </button>
      </div>
    </header>
  );
}
