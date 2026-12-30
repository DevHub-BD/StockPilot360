import PermissionDenied from "@/components/layout/PermissionDenied";
import { SalesWorkspace } from "@/features/sales";
import { getPageAccess } from "@/lib/access.server";

export default async function SalesPage() {
  const allowed = await getPageAccess("sales_order:read");
  if (!allowed) return <PermissionDenied />;
  return <SalesWorkspace />;
}
