import { Suspense } from "react";
import AppShell from "@/components/layout/AppShell";

export const instant = false;

export default function PlatformLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <AppShell>
      <Suspense fallback={<div className="p-8">Loading platform workspace...</div>}>
        {children}
      </Suspense>
    </AppShell>
  );
}
