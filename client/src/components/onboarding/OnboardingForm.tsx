"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import OrganizationForm from "./OrganizationForm";
import OnboardingProgress from "./OnboardingProgress";

export default function OnboardingForm() {
  const router = useRouter();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const isSubmitting = useRef(false);

  const handleOrganizationSubmit = async (data: {
    name: string;
    slug: string;
    type: string;
    email: string;
    phone: string;
  }) => {
    if (isSubmitting.current) {
      return;
    }

    isSubmitting.current = true;
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/organizations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      });

      const result: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof result === "object" &&
          result !== null &&
          "message" in result &&
          typeof result.message === "string"
            ? result.message
            : "Unable to create organization.";
        throw new Error(message);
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
      isSubmitting.current = false;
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
