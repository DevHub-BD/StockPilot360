"use client";

import { authClient } from "@/lib/auth-client";
import { Bell } from "lucide-react";
import { useRouter } from "next/navigation";

export default function Navbar({
  organizationName,
  roleName,
  userName,
}: {
  organizationName: string;
  roleName: string;
  userName: string;
}) {
  const router = useRouter();

  const handleLogout = async () => {
    await authClient.signOut();
    router.push("/auth/login");
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-gray-200 bg-white px-6">
      <div>
        <p className="text-sm text-gray-500">Workspace</p>
        <h2 className="font-semibold text-gray-900">
          {organizationName}
        </h2>
      </div>

      <div className="flex items-center gap-4">
        <button
          type="button"
          aria-label="Notifications"
          className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
        >
          <Bell/>
          
        </button>

        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 font-semibold text-blue-700">
            U
          </div>

          <div className="hidden sm:block">
            <p className="text-sm font-semibold text-gray-800">
              {userName}
            </p>
            <p className="text-xs text-gray-500">{roleName}</p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="flex items-center gap-2 rounded-xl bg-red-50 px-5 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-100 disabled:opacity-60"
        >
          Logout
        </button>
      </div>
    </header>
  );
}