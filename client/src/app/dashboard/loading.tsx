export default function DashboardLoading() {
  return (
    <div className="animate-pulse space-y-8">
      <div className="h-8 w-64 rounded bg-gray-200" />

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="h-36 rounded-xl bg-gray-200"
          />
        ))}
      </div>

      <div className="h-72 rounded-xl bg-gray-200" />
    </div>
  );
}