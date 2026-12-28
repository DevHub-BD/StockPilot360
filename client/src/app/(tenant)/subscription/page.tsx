import PermissionDenied from "@/components/layout/PermissionDenied";
import SubscriptionWorkspace from "@/features/auth/SubscriptionWorkspace";
import { getPageAccess } from "@/lib/access.server";

export default async function SubscriptionPage() {
  const allowed = await getPageAccess("subscription:view");
  if (!allowed) return <PermissionDenied />;
  return <SubscriptionWorkspace />;
}
