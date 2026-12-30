import OrganizationAccessSettings from "@/features/auth/OrganizationAccessSettings";
import PermissionDenied from "@/components/layout/PermissionDenied";
import { getPageAccess } from "@/lib/access.server";

export default async function UsersPage() {
  const allowed = await getPageAccess("user:read");
  if (!allowed) return <PermissionDenied />;
  return <OrganizationAccessSettings />;
}
