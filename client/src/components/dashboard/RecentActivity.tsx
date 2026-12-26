import { recentActivities } from "@/lib/dashboard";

export default function RecentActivity() {
  return (
    <section className="rounded-xl border border-gray-200 bg-white">
      <div className="border-b border-gray-200 px-6 py-5">
        <h2 className="font-semibold text-gray-900">
          Recent Activity
        </h2>

        <p className="mt-1 text-sm text-gray-500">
          Latest updates from your organization
        </p>
      </div>

      <div className="divide-y divide-gray-100">
        {recentActivities.map((activity) => (
          <div
            key={activity.id}
            className="flex flex-col justify-between gap-3 px-6 py-4 sm:flex-row sm:items-center"
          >
            <div>
              <h3 className="text-sm font-medium text-gray-900">
                {activity.title}
              </h3>

              <p className="mt-1 text-sm text-gray-500">
                {activity.description}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
                {activity.status}
              </span>

              <span className="whitespace-nowrap text-xs text-gray-400">
                {activity.time}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}