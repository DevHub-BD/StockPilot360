"use client";

export default function OnboardingError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="max-w-md rounded-2xl border bg-white p-8 text-center shadow-sm">
        <h2 className="text-xl font-bold text-slate-900">
          Something went wrong!
        </h2>

        <p className="mt-3 text-sm text-slate-500">
          {error.message || "Unable to load onboarding page."}
        </p>

        <button
          onClick={reset}
          className="mt-6 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Try Again
        </button>
      </div>
    </div>
  );
}
