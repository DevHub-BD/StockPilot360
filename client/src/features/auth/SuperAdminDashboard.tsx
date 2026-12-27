"use client";

import { useCallback, useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import { ApiError, apiClient } from "@/lib/api/client";

interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  type: string;
  status: "ACTIVE" | "SUSPENDED";
  createdAt: string;
}

function fetchOrganizations() {
  return apiClient<{ organizations: OrganizationSummary[] }>(
    "/api/admin/organizations",
  );
}

export default function SuperAdminDashboard() {
  const [organizations, setOrganizations] = useState<OrganizationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadOrganizations = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetchOrganizations();
      setOrganizations(response.organizations);
    } catch (cause) {
      setError(cause instanceof ApiError || cause instanceof Error
        ? cause.message
        : "Unable to load organizations.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchOrganizations()
      .then((result) => {
        if (active) setOrganizations(result.organizations);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof ApiError || cause instanceof Error
            ? cause.message
            : "Unable to load organizations.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const changeStatus = async (organization: OrganizationSummary) => {
    const status = organization.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    setError("");
    setNotice("");
    try {
      await apiClient(
        `/api/admin/organizations/${encodeURIComponent(organization.id)}/status`,
        { method: "PATCH", body: JSON.stringify({ status }) },
      );
      setNotice(`${organization.name} is now ${status.toLowerCase()}.`);
      await loadOrganizations();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update organization.");
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 p-8">
      <h1 className="text-2xl font-bold text-slate-900">Super Admin</h1>
      <p className="mt-2 text-sm text-slate-600">
        Platform organization access. All status changes are recorded in the audit log.
      </p>
      {error && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-5 rounded-lg bg-green-50 p-3 text-sm text-green-700">{notice}</p>}
      {loading ? (
        <div className="mt-6 animate-pulse rounded-xl bg-white p-8">Loading organizations...</div>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100">
              <tr>
                <th className="px-4 py-3">Organization</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {organizations.map((organization) => (
                <tr key={organization.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{organization.name}</p>
                    <p className="text-slate-500">{organization.slug}</p>
                  </td>
                  <td className="px-4 py-3">{organization.type}</td>
                  <td className="px-4 py-3">{organization.status}</td>
                  <td className="px-4 py-3">
                    <Button
                      type="button"
                      onClick={() => void changeStatus(organization)}
                      className={organization.status === "ACTIVE" ? "bg-red-600" : "bg-green-700"}
                    >
                      {organization.status === "ACTIVE" ? "Suspend" : "Reactivate"}
                    </Button>
                  </td>
                </tr>
              ))}
              {organizations.length === 0 && (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">No organizations found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
