import PermissionDenied from "@/components/layout/PermissionDenied";
import { TransfersWorkspace } from "@/features/transfers";
import { getPageAccess } from "@/lib/access.server";

export default async function TransfersPage() {
  const allowed = await getPageAccess("transfer:read");
  if (!allowed) return <PermissionDenied />;
  return <TransfersWorkspace />;
}
