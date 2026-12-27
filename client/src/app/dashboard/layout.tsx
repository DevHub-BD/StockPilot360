
import { Suspense } from "react";
import Sidebar from "@/components/dashboard/Sidebar";
import Navbar from "@/components/dashboard/Navbar";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { resolveDashboardContext } from "@/lib/dashboard-rbac";

function DashboardFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <p className="text-sm text-gray-500">
        Verifying your session...
      </p>
    </div>
  );
}

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <DashboardLayoutAuthenticated>{children}</DashboardLayoutAuthenticated>
    </Suspense>
  );
}

async function DashboardLayoutAuthenticated({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user?.id) {
    redirect("/auth/login");
  }

  const dashboardContext = await resolveDashboardContext(session.user.id);
  const resolvedContext =
    dashboardContext.status === "OK" ? dashboardContext.context : null;

  return (
    <div className="min-h-screen bg-gray-50">
      <Sidebar permissionKeys={resolvedContext?.permissionKeys ?? []} />

      <div className="min-h-screen pl-64">
        <Navbar
          organizationName={resolvedContext?.organizationName ?? "StockPilot 360"}
          roleName={resolvedContext?.roleName ?? "Member"}
          userName={session.user.name || "User"}
        />

        <main className="p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
