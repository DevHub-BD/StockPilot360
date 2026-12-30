import PermissionDenied from "@/components/layout/PermissionDenied";
import { ProductsWorkspace } from "@/features/products";
import { getPageAccess } from "@/lib/access.server";

export default async function ProductsPage() {
  const allowed = await getPageAccess("product:read");
  if (!allowed) return <PermissionDenied />;
  return <ProductsWorkspace />;
}
