import TenantPagePlaceholder from "@/components/layout/TenantPagePlaceholder";
export default function SalesPage() {
  return <TenantPagePlaceholder title="Sales" permission="sales_order:read" description="Orders, invoices, and customer activity will appear here." />;
}
