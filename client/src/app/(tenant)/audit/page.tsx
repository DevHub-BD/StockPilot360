import PermissionDenied from "@/components/layout/PermissionDenied";
import { AuditWorkspace } from "@/features/audit";
import { getPageAccess } from "@/lib/access.server";

export default async function AuditPage() {
  const allowed = await getPageAccess("audit:read");
  if (!allowed) return <PermissionDenied />;
  return <AuditWorkspace />;
}
