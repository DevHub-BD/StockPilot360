import PermissionDenied from "@/components/layout/PermissionDenied";
import { WarehousesWorkspace } from "@/features/warehouses";
import { getPageAccess } from "@/lib/access.server";

export default async function WarehousesPage() {
  const allowed = await getPageAccess("warehouse:read");
  if (!allowed) return <PermissionDenied />;
  return <WarehousesWorkspace />;
}
