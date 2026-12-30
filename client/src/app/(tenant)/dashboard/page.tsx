
import { Suspense } from "react";

import { getPageAccess } from "@/lib/access.server";
import PermissionDenied from "@/components/layout/PermissionDenied";
import { RoleDashboardHome } from "@/features/dashboard";

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  const allowed = await getPageAccess();

  if (!allowed) {
    return <PermissionDenied />;
  }

  return <RoleDashboardHome />;
}

function DashboardLoading() {
  return (
    <div className="container mx-auto animate-pulse space-y-6">
      <div className="h-8 w-56 rounded-md bg-muted" />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="h-28 rounded-lg bg-muted"
          />
        ))}
      </div>

      <div className="h-72 rounded-lg bg-muted" />
    </div>
  );
}
