import type { ReactNode } from "react";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import { AccessProvider } from "./AccessProvider";

export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <AccessProvider>
      <div className="min-h-screen bg-gray-50">
        <Sidebar />
        <div className="min-h-screen pl-64">
          <Topbar />
          <main className="p-6 lg:p-8">{children}</main>
        </div>
      </div>
    </AccessProvider>
  );
}
