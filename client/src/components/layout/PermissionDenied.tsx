import Link from "next/link";

export default function PermissionDenied() {
  return (
    <section
      role="alert"
      className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm"
    >
      <h1 className="text-xl font-semibold text-slate-900">
        You do not have permission
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        Your account cannot open this page.
      </p>
      <Link
        href="/dashboard"
        className="mt-6 inline-flex rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
      >
        Back to dashboard
      </Link>
    </section>
  );
}
