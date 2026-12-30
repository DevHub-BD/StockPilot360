import { getPageAccess } from "@/lib/access.server";
import type { Permission } from "@/lib/permissions";
import PermissionDenied from "./PermissionDenied";
import EmptyState from "@/components/ui/EmptyState";

export default async function TenantPagePlaceholder({
  title,
  description,
  permission,
}: {
  title: string;
  description: string;
  permission: Permission;
}) {
  const allowed = await getPageAccess(permission);
  if (!allowed) return <PermissionDenied />;

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold text-slate-900">{title}</h1>
      <EmptyState title={`${title} workspace`} description={description} />
    </div>
  );
}
