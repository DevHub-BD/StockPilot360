import { getPageAccess } from "@/lib/access.server";
import PermissionDenied from "@/components/layout/PermissionDenied";
import { RoleDashboardHome } from "@/features/dashboard";

export default async function DashboardPage() {
  const allowed = await getPageAccess();
  if (!allowed) return <PermissionDenied />;
  return <RoleDashboardHome />;
}
