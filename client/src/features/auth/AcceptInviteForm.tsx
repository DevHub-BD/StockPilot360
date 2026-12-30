"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { ROLE_LABELS, isSystemRole } from "@/lib/permissions";

interface InviteDetails {
  email: string;
  role: string;
  organizationName: string;
  expiresAt: string;
}

export default function AcceptInviteForm({ token }: { token: string }) {
  const [details, setDetails] = useState<InviteDetails | null>(null);
  const [loadingInvite, setLoadingInvite] = useState(Boolean(token));
  const [loadError, setLoadError] = useState(
    token ? "" : "This invitation link is invalid or has expired.",
  );
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState<{ email: string; organizationName: string } | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    apiClient<InviteDetails>(`/api/invites/${encodeURIComponent(token)}`)
      .then((res) => {
        if (active) setDetails(res);
      })
      .catch((cause: unknown) => {
        if (active) {
          setLoadError(
            cause instanceof Error ? cause.message : "This invitation link is invalid or has expired.",
          );
        }
      })
      .finally(() => {
        if (active) setLoadingInvite(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiClient<{ accepted: boolean; email: string; organizationName: string }>(
        `/api/invites/${encodeURIComponent(token)}/accept`,
        {
          method: "POST",
          body: JSON.stringify({ name, password }),
        },
      );
      setAccepted({ email: res.email, organizationName: res.organizationName });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not accept the invitation.");
    } finally {
      setSubmitting(false);
    }
  };

  const roleLabel = details && isSystemRole(details.role) ? ROLE_LABELS[details.role] : details?.role;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f8fafc] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">Accept invitation</h1>

          {loadingInvite && <p className="mt-4 text-sm text-slate-500">Checking invitation...</p>}

          {!loadingInvite && loadError && (
            <div role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {loadError}
              <p className="mt-3">
                <Link href="/login" className="font-semibold underline">
                  Back to login
                </Link>
              </p>
            </div>
          )}

          {!loadingInvite && details && !accepted && (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <p className="text-sm text-slate-600">
                You were invited to join{" "}
                <span className="font-semibold text-slate-900">{details.organizationName}</span> as{" "}
                <span className="font-semibold text-slate-900">{roleLabel}</span>.
              </p>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Email</label>
                <input
                  type="email"
                  value={details.email}
                  readOnly
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600"
                />
              </div>
              <div>
                <label htmlFor="invite-name" className="mb-1 block text-sm font-medium text-slate-700">
                  Your name
                </label>
                <input
                  id="invite-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div>
                <label htmlFor="invite-password" className="mb-1 block text-sm font-medium text-slate-700">
                  Set a password
                </label>
                <input
                  id="invite-password"
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
                <p className="mt-1 text-xs text-slate-500">At least 8 characters.</p>
              </div>
              <div>
                <label htmlFor="invite-confirm" className="mb-1 block text-sm font-medium text-slate-700">
                  Confirm password
                </label>
                <input
                  id="invite-confirm"
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              {error && (
                <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-blue-600 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
              >
                {submitting ? "Creating account..." : "Set password & join"}
              </button>
            </form>
          )}

          {accepted && (
            <div role="status" className="mt-4 space-y-3">
              <p className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
                Your account is active. You can now sign in with {accepted.email}.
              </p>
              <Link
                href="/login"
                className="inline-block rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Go to login
              </Link>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
