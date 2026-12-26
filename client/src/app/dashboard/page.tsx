import DashboardHeader from "@/components/dashboard/DashboardHeader";
import OverviewCards from "@/components/dashboard/OverviewCards";
import RecentActivity from "@/components/dashboard/RecentActivity";

export default function DashboardPage() {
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