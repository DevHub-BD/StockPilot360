import PermissionDenied from "@/components/layout/PermissionDenied";
import { ReportsWorkspace } from "@/features/reports";
import { getPageAccess } from "@/lib/access.server";

export default async function ReportsPage() {
  const allowed = await getPageAccess("report:read");
  if (!allowed) return <PermissionDenied />;
  return <ReportsWorkspace />;
}
