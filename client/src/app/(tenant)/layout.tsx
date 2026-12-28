import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import AppShell from "@/components/layout/AppShell";

export const instant = false;

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }
  if ("role" in session.user && session.user.role === "SUPER_ADMIN") {
    redirect("/platform/dashboard");
  }
  if ("status" in session.user && session.user.status !== "ACTIVE") {
    redirect("/login");
  }
  const organizationId =
    "organizationId" in session.user ? session.user.organizationId : null;
  if (typeof organizationId === "string") {
    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { status: true },
    });
    if (!organization || organization.status !== "ACTIVE") {
      redirect("/login");
    }
  }

  return (
    <AppShell>
      <Suspense fallback={<div className="animate-pulse rounded-xl bg-white p-8">Loading workspace...</div>}>
        {children}
      </Suspense>
    </AppShell>
  );
}