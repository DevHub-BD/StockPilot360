
import { Suspense } from "react";

import { getPageAccess } from "@/lib/access.server";
import PermissionDenied from "@/components/layout/PermissionDenied";
import { WarehousesWorkspace } from "@/features/warehouses";

export default function WarehousesPage() {
  return (
    <Suspense fallback={<WarehousesLoading />}>
      <WarehousesContent />
    </Suspense>
  );
}

async function WarehousesContent() {
  const allowed = await getPageAccess("warehouse:read");

  if (!allowed) {
    return <PermissionDenied />;
  }

  return <WarehousesWorkspace />;
}

function WarehousesLoading() {
  return (
    <div className="container mx-auto animate-pulse space-y-6">
      <div className="h-8 w-52 rounded-md bg-muted" />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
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
