import { Suspense } from "react";
import AppShell from "@/components/layout/AppShell";

export const instant = false;

export default function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <AppShell>
      <Suspense fallback={<div className="p-8">Loading admin workspace...</div>}>
        {children}
      </Suspense>
    </AppShell>
  );
}
