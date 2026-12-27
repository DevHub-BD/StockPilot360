import { getPageAccess } from "@/lib/access.server";
import PermissionDenied from "@/components/layout/PermissionDenied";
import DashboardHeader from "@/features/dashboard/DashboardHeader";
import OverviewCards from "@/features/dashboard/OverviewCards";
import RecentActivity from "@/features/dashboard/RecentActivity";

export default async function DashboardPage() {
  const allowed = await getPageAccess();
  if (!allowed) return <PermissionDenied />;

  return (
    <div className="mx-auto container">
      <DashboardHeader />

      <OverviewCards />

      <div className="mt-8">
        <RecentActivity />
      </div>
    </div>
  );
}