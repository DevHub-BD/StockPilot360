import { getPageAccess } from "@/lib/access.server";
import PermissionDenied from "@/components/layout/PermissionDenied";
import SuperAdminDashboard from "@/features/auth/SuperAdminDashboard";

export default async function PlatformDashboardPage() {
  const allowed = await getPageAccess("platform:organisation_read", true);
  if (!allowed) return <PermissionDenied />;

  return <SuperAdminDashboard />;
}
