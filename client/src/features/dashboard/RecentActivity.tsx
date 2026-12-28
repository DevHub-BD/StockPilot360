"use client";

import { useEffect, useState } from "react";
import EmptyState from "@/components/ui/EmptyState";
import Skeleton from "@/components/ui/Skeleton";
import { getDashboardSummary, type DashboardActivity } from "@/lib/api/dashboard.api";
import { formatDate } from "@/lib/formatters";

export default function RecentActivity() {
  const [activities, setActivities] = useState<DashboardActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getDashboardSummary()
      .then((res) => {
        if (active) setActivities(res.activities);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load recent activity.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <Skeleton className="h-56 rounded-xl" />;
  }

  return (
    <section className="rounded-xl border border-gray-200 bg-white">
      <div className="border-b border-gray-200 px-6 py-5">
        <h2 className="font-semibold text-gray-900">Recent Activity</h2>
        <p className="mt-1 text-sm text-gray-500">
          Live stock movements and security events from your organization
        </p>
      </div>

      {error ? (
        <p role="alert" className="p-6 text-sm text-red-700">{error}</p>
      ) : activities.length === 0 ? (
        <div className="p-6">
          <EmptyState
            title="No activity yet"
            description="Receive stock via Procurement, fulfill sales orders, or transfer between godowns to see live activity."
          />
        </div>
      ) : (
        <div className="divide-y divide-gray-100">
          {activities.map((activity) => (
            <div
              key={activity.id}
              className="flex flex-col justify-between gap-3 px-6 py-4 sm:flex-row sm:items-center"
            >
              <div>
                <h3 className="text-sm font-medium text-gray-900">{activity.title}</h3>
                <p className="mt-1 text-sm text-gray-500">{activity.description}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
                  {activity.status}
                </span>
                <span className="whitespace-nowrap text-xs text-gray-400">
                  {formatDate(activity.createdAt)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
