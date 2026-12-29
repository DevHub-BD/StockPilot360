"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { loginDestination } from "@/lib/auth-flow";
import { apiClient } from "@/lib/api/client";
import type { AccessProfile } from "@/lib/permissions";

const BLOCKED_MESSAGES: Record<string, string> = {
  ACCOUNT_DISABLED: "Your account is disabled. Contact your admin.",
  ORGANIZATION_SUSPENDED: "Your company account is suspended.",
  INVALID_CREDENTIALS: "Invalid email or password.",
};

export default function LoginPage() {
  const router = useRouter();

  const demoCredentialsEnabled =
    process.env.NEXT_PUBLIC_ENABLE_DEMO_CREDENTIALS === "true";
  const [email, setEmail] = useState(
    demoCredentialsEnabled ? process.env.NEXT_PUBLIC_DEMO_EMAIL ?? "" : "",
  );
  const [password, setPassword] = useState(
    demoCredentialsEnabled ? process.env.NEXT_PUBLIC_DEMO_PASSWORD ?? "" : "",
  );
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    if (!email || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await authClient.signIn.email({
        email,
        password,
        rememberMe,
      });

      if (error) {
        const code = (error as { code?: string }).code;
        setError(
          (code && BLOCKED_MESSAGES[code]) ||
            error.message ||
            "Invalid email or password.",
        );
        return;
      }

      let destination = "/dashboard";
      try {
        const profile = await apiClient<AccessProfile>("/api/me");
        destination = loginDestination(profile.role, profile.organizationId);
      } catch {
        const user = (data as {
          user?: { role?: string; organizationId?: string | null };
        } | null)?.user;
        destination = loginDestination(user?.role, user?.organizationId);
      }

      router.push(destination);
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#f8fafc] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">

        {/* Brand */}
        <div className="text-center mb-8">

          <h1 className="mt-6 text-2xl font-bold text-slate-900">
            Welcome back
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Sign in to your StockPilot 360 account.
          </p>
        </div>

        {/* Login Card */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-7">

          <form onSubmit={handleSubmit} className="space-y-5">

            {/* Email */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Email Address
              </label>

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
                className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            {/* Password */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-medium text-slate-700">
                  Password
                </label>

              </div>

              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 pr-20 text-sm outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500 hover:text-blue-600"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {/* Remember me */}
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="accent-blue-600"
              />
              Remember me
            </label>

            {/* Error */}
            {error && (
              <p
                role="alert"
                className="text-sm text-red-600 bg-red-50 p-3 rounded-lg"
              >
                {error}
              </p>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold rounded-lg py-3 transition"
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>

          </form>

          <p className="mt-4 text-center text-sm text-slate-500">
            <Link href="/forgot-password" className="font-semibold text-blue-600 hover:underline">
              Forgot password?
            </Link>
          </p>

          {/* Register Link */}
          <p className="mt-6 text-center text-sm text-slate-500">
            Don&apos;t have an account?{" "}
            <Link
              href="/register"
              className="font-semibold text-blue-600 hover:underline"
            >
              Create account
            </Link>
          </p>

        </div>

      </div>
    </main>
  );
}