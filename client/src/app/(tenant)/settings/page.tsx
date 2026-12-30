import OrganizationAccessSettings from "@/features/auth/OrganizationAccessSettings";
import { getPageAccess } from "@/lib/access.server";
import PermissionDenied from "@/components/layout/PermissionDenied";

export default async function SettingsPage() {
  const allowed = await getPageAccess("settings:read");
  if (!allowed) return <PermissionDenied />;
  return <OrganizationAccessSettings />;
}
