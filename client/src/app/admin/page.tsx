import PermissionDenied from "@/components/layout/PermissionDenied";
import SuperAdminDashboard from "@/features/auth/SuperAdminDashboard";
import { getPageAccess } from "@/lib/access.server";

export default async function AdminPage() {
  const allowed = await getPageAccess("platform:organisation_read", true);
  if (!allowed) return <PermissionDenied />;

  return <SuperAdminDashboard />;
}
