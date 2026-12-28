import PermissionDenied from "@/components/layout/PermissionDenied";
import { FinanceWorkspace } from "@/features/finance";
import { getPageAccess } from "@/lib/access.server";

export default async function FinancePage() {
  const allowed = await getPageAccess("finance:read");
  if (!allowed) return <PermissionDenied />;
  return <FinanceWorkspace />;
}
