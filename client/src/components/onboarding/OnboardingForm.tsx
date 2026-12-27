"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import OrganizationForm from "./OrganizationForm";
import OnboardingProgress from "./OnboardingProgress";

export default function OnboardingForm() {
  const router = useRouter();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleOrganizationSubmit = async (data: {
    name: string;
    slug: string;
    type: string;
    email: string;
    phone: string;
  }) => {
    setLoading(true);
    setError("");

    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");

      if (!apiUrl) {
        throw new Error("Organization API is not configured.");
      }

      const response = await fetch(
        `${apiUrl}/api/organizations`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify(data),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Failed to create organization"
        );
      }

      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <OnboardingProgress />

      <div className="mb-6">
        <h2 className="text-xl font-bold text-slate-900">
          Create your organization
        </h2>

        <p className="mt-2 text-sm text-slate-500">
          Tell us about your company to get started.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-lg bg-red-50 p-3 text-sm text-red-600"
        >
          {error}
        </div>
      )}

      <OrganizationForm
        onSubmit={handleOrganizationSubmit}
        loading={loading}
      />
    </div>
  );
}
