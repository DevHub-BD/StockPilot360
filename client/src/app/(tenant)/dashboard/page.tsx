import { Suspense } from "react";

import { getPageAccess } from "@/lib/access.server";
import PermissionDenied from "@/components/layout/PermissionDenied";
import DashboardHeader from "@/features/dashboard/DashboardHeader";
import OverviewCards from "@/features/dashboard/OverviewCards";
import RecentActivity from "@/features/dashboard/RecentActivity";

async function DashboardContent() {
  const allowed = await getPageAccess();

  if (!allowed) {
    return <PermissionDenied />;
  }

  return (
    <main className="container mx-auto">
      <DashboardHeader />

      <OverviewCards />

      <section className="mt-8">
        <RecentActivity />
      </section>
    </main>
  );
}

function DashboardLoading() {
  return (
    <main className="container mx-auto animate-pulse space-y-6">
      <div className="h-10 w-48 rounded bg-gray-200" />
      <div className="h-32 rounded bg-gray-200" />
      <div className="h-64 rounded bg-gray-200" />
    </main>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <DashboardContent />
    </Suspense>
  );
}