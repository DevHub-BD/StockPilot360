import { AuditWorkspace } from "@/features/audit";
import { getPageAccess } from "@/lib/access.server";
import PermissionDenied from "@/components/layout/PermissionDenied";

export default async function PlatformAuditPage() {
  const allowed = await getPageAccess("platform:audit_read", true);
  if (!allowed) return <PermissionDenied />;

  return <AuditWorkspace platform />;
}
