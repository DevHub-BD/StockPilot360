"use client";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="rounded-xl border border-red-200 bg-white p-8">
      <h2 className="text-xl font-bold text-slate-900">Dashboard unavailable</h2>
      <p className="mt-2 text-sm text-slate-600">
        {error.message || "Unable to load this workspace."}
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-5 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
      >
        Try again
      </button>
    </div>
  );
}
