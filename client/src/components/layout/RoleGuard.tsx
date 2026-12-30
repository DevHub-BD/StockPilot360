"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { hasPermission } from "@/lib/permissions";
import { useAccess } from "./AccessProvider";

export default function RoleGuard({
  permission,
  children,
}: {
  permission: string | readonly string[];
  children: ReactNode;
}) {
  const { profile, loading, error } = useAccess();

  if (loading) {
    return <div className="animate-pulse rounded-xl bg-white p-8">Checking access...</div>;
  }
  if (error || !profile) {
    return (
      <div role="alert" className="rounded-xl bg-red-50 p-5 text-sm text-red-700">
        {error ?? "Unable to verify your account."}
      </div>
    );
  }
  if (!profile.organizationId) {
    return <AccessDenied />;
  }
  if (!hasPermission(profile.permissions, permission)) {
    return <AccessDenied />;
  }

  return children;
}

function AccessDenied() {
  return (
    <section role="alert" className="rounded-xl border bg-white p-8 text-center">
      <h1 className="font-semibold text-slate-900">You do not have permission</h1>
      <p className="mt-2 text-sm text-slate-600">Your account cannot open this page.</p>
      <Link href="/dashboard" className="mt-5 inline-block font-semibold text-blue-700">
        Back to dashboard
      </Link>
    </section>
  );
}
