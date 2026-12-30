import PermissionDenied from "@/components/layout/PermissionDenied";
import { IntelligenceWorkspace } from "@/features/intelligence";
import { getPageAccess } from "@/lib/access.server";

export default async function IntelligencePage() {
  const allowed = await getPageAccess("intelligence:read");
  if (!allowed) return <PermissionDenied />;
  return <IntelligenceWorkspace />;
}
