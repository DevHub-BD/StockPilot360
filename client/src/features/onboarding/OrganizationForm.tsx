"use client";

import { useState } from "react";
import { organizationSchema } from "@/lib/validation/organization.schema";
import { organizationSlugFromName } from "@/lib/organization-slug";
import OrganizationTypeSelect from "./OrganizationTypeSelect";

interface OrganizationFormProps {
  onSubmit: (data: {
    name: string;
    slug: string;
    type: string;
    email: string;
    phone: string;
  }) => Promise<void>;
  loading: boolean;
}

export default function OrganizationForm({
  onSubmit,
  loading,
}: OrganizationFormProps) {
  const [form, setForm] = useState({
    name: "",
    slug: "",
    type: "",
    email: "",
    phone: "",
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [slugEdited, setSlugEdited] = useState(false);

  const updateField = (name: string, value: string) => {
    if (name === "slug") setSlugEdited(true);
    setForm((previous) => {
      const next = { ...previous, [name]: value };
      if (name === "name" && !slugEdited) {
        next.slug = organizationSlugFromName(value);
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const result = organizationSchema.safeParse(form);

    if (!result.success) {
      const fieldErrors: Record<string, string> = {};

      result.error.issues.forEach((issue) => {
        const field = issue.path[0];

        if (field) {
          fieldErrors[String(field)] = issue.message;
        }
      });

      setErrors(fieldErrors);
      return;
    }

    setErrors({});
    await onSubmit(result.data);
  };

  const inputClass =
    "w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

  const renderInput = (
    name: "name" | "slug" | "email" | "phone",
    label: string,
    placeholder: string,
    type = "text"
  ) => (
    <div>
      <label className="mb-2 block text-sm font-medium text-slate-700">
        {label}
      </label>

      <input
        type={type}
        value={form[name]}
        onChange={(e) => updateField(name, e.target.value)}
        placeholder={placeholder}
        className={inputClass}
      />

      {errors[name] && (
        <p className="mt-1 text-xs text-red-600">{errors[name]}</p>
      )}
    </div>
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {renderInput("name", "Organization Name", "ABC Traders")}

      {renderInput("slug", "Organization Slug", "abc-traders")}

      <OrganizationTypeSelect
        value={form.type}
        onChange={(value) => updateField("type", value)}
        error={errors.type}
      />

      {renderInput(
        "email",
        "Contact Email",
        "company@example.com",
        "email"
      )}

      {renderInput(
        "phone",
        "Phone Number",
        "+8801XXXXXXXXX",
        "tel"
      )}

      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-lg bg-blue-600 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? "Creating organization..." : "Create Organization"}
      </button>
    </form>
  );
}
