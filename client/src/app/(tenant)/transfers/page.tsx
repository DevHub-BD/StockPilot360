
import { Suspense } from "react";

import PermissionDenied from "@/components/layout/PermissionDenied";
import { TransfersWorkspace } from "@/features/transfers";
import { getPageAccess } from "@/lib/access.server";

export default function TransfersPage() {
  return (
    <Suspense fallback={<TransfersLoading />}>
      <TransfersContent />
    </Suspense>
  );
}

async function TransfersContent() {
  const allowed = await getPageAccess("transfer:read");

  if (!allowed) {
    return <PermissionDenied />;
  }

  return <TransfersWorkspace />;
}

function TransfersLoading() {
  return (
    <div className="container mx-auto animate-pulse space-y-6">
      <div className="h-8 w-48 rounded-md bg-muted" />
      <div className="h-12 w-full rounded-md bg-muted" />
      <div className="h-64 w-full rounded-lg bg-muted" />
    </div>
  );
}
