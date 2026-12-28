import PermissionDenied from "@/components/layout/PermissionDenied";
import { ProcurementWorkspace } from "@/features/procurement";
import { getPageAccess } from "@/lib/access.server";

export default async function ProcurementPage() {
  const allowed = await getPageAccess("supplier:read");
  if (!allowed) return <PermissionDenied />;
  return <ProcurementWorkspace />;
}
