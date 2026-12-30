"use client";

import { useCallback, useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import EmptyState from "@/components/ui/EmptyState";
import Modal from "@/components/ui/Modal";
import Skeleton from "@/components/ui/Skeleton";
import Table from "@/components/ui/Table";
import { ApiError, apiClient } from "@/lib/api/client";
import { formatDate } from "@/lib/formatters";

interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  type: string;
  status: "ACTIVE" | "SUSPENDED";
  plan?: string;
  trialEndsAt?: string | null;
  trialDaysLeft?: number | null;
  trialExpired?: boolean;
  ownerEmail?: string | null;
  userCount?: number;
  warehouseCount?: number;
  productCount?: number;
  createdAt: string;
}

interface PlatformSummary {
  total: number;
  active: number;
  suspended: number;
  trial: number;
  trialsEndingSoon: number;
}

const PLAN_OPTIONS = ["TRIAL", "STARTER", "PRO", "ENTERPRISE"] as const;
type PlanOption = (typeof PLAN_OPTIONS)[number];

function fetchOrganizations() {
  return apiClient<{ summary: PlatformSummary; organizations: OrganizationSummary[] }>(
    "/api/admin/organizations",
  );
}

export default function SuperAdminDashboard() {
  const [organizations, setOrganizations] = useState<OrganizationSummary[]>([]);
  const [summary, setSummary] = useState<PlatformSummary>({
    total: 0,
    active: 0,
    suspended: 0,
    trial: 0,
    trialsEndingSoon: 0,
  });
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmTarget, setConfirmTarget] = useState<OrganizationSummary | null>(null);
  const [planTarget, setPlanTarget] = useState<OrganizationSummary | null>(null);
  const [planValue, setPlanValue] = useState<PlanOption>("TRIAL");
  const [planSaving, setPlanSaving] = useState(false);

  const loadOrganizations = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetchOrganizations();
      setOrganizations(response.organizations);
      if (response.summary) setSummary(response.summary);
      setLoaded(true);
    } catch (cause) {
      setLoaded(false);
      setError(
        cause instanceof ApiError || cause instanceof Error
          ? cause.message
          : "Unable to load organizations.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchOrganizations()
      .then((result) => {
        if (!active) return;
        setOrganizations(result.organizations);
        if (result.summary) setSummary(result.summary);
        setLoaded(true);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setLoaded(false);
        setError(
          cause instanceof ApiError || cause instanceof Error
            ? cause.message
            : "Unable to load organizations.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const confirmStatusChange = async () => {
    if (!confirmTarget) return;
    const status = confirmTarget.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    setError("");
    setNotice("");
    try {
      await apiClient(
        `/api/admin/organizations/${encodeURIComponent(confirmTarget.id)}/status`,
        { method: "PATCH", body: JSON.stringify({ status }) },
      );
      setNotice(`${confirmTarget.name} is now ${status.toLowerCase()}.`);
      setConfirmTarget(null);
      await loadOrganizations();
    } catch (cause) {
      setConfirmTarget(null);
      setError(cause instanceof Error ? cause.message : "Could not update organization.");
    }
  };

  const openPlanModal = (organization: OrganizationSummary) => {
    setPlanTarget(organization);
    setPlanValue(
      PLAN_OPTIONS.includes(organization.plan as PlanOption)
        ? (organization.plan as PlanOption)
        : "TRIAL",
    );
  };

  const updatePlan = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!planTarget) return;
    setPlanSaving(true);
    setError("");
    setNotice("");
    try {
      await apiClient(
        `/api/admin/organizations/${encodeURIComponent(planTarget.id)}/plan`,
        { method: "PATCH", body: JSON.stringify({ plan: planValue }) },
      );
      setNotice(`${planTarget.name} plan set to ${planValue}.`);
      setPlanTarget(null);
      await loadOrganizations();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update plan.");
    } finally {
      setPlanSaving(false);
    }
  };

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0B3D66] dark:text-white">
          Platform Dashboard (Super Admin)
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Platform-level organization status & usage only. Tenant business data is strictly hidden.
        </p>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between rounded-lg bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>
          {!loading && (
            <button type="button" onClick={() => void loadOrganizations()} className="font-semibold underline">
              Retry
            </button>
          )}
        </div>
      )}
      {notice && (
        <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
          {notice}
        </p>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-24 w-full" />)}
        </div>
      ) : !loaded ? null : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: "Total Organizations", value: summary.total, accent: "text-[#0B3D66]" },
              { label: "Trial Organizations", value: summary.trial, accent: "text-blue-600" },
              { label: "Active", value: summary.active, accent: "text-emerald-600" },
              { label: "Suspended", value: summary.suspended, accent: "text-red-600" },
              { label: "Trials Ending Soon", value: summary.trialsEndingSoon, accent: "text-amber-600" },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</p>
                <p className={`mt-2 text-2xl font-bold ${card.accent} dark:text-white`}>
                  {card.value}
                </p>
              </div>
            ))}
          </div>

          {organizations.length === 0 ? (
            <EmptyState
              title="No organizations yet"
              description="Organizations created via onboarding will appear here."
            />
          ) : (
            <Table
              headers={[
                "Organization",
                "Owner Email",
                "Plan / Trial",
                "Usage (Users / Godowns / SKUs)",
                "Created",
                "Status",
                "Action",
              ]}
            >
              {organizations.map((org) => (
                <tr
                  key={org.id}
                  className="border-t border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900"
                >
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900 dark:text-white">{org.name}</p>
                    <p className="text-xs text-slate-500">{org.slug} · {org.type}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    {org.ownerEmail ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    <p className="font-semibold text-slate-800 dark:text-slate-100">{org.plan ?? "TRIAL"}</p>
                    {(!org.plan || org.plan === "TRIAL") && (
                      <p className={org.trialExpired ? "text-red-600" : "text-slate-500"}>
                        {org.trialExpired
                          ? "Trial expired"
                          : org.trialDaysLeft !== null && org.trialDaysLeft !== undefined
                            ? `${org.trialDaysLeft} day(s) left`
                            : org.trialEndsAt
                              ? `Ends ${formatDate(org.trialEndsAt)}`
                              : "No end date"}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                    {org.userCount ?? 0} users · {org.warehouseCount ?? 0} godowns · {org.productCount ?? 0} SKUs
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{formatDate(org.createdAt)}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        org.status === "ACTIVE"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-red-50 text-red-700"
                      }`}
                    >
                      {org.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        onClick={() => openPlanModal(org)}
                        className="bg-slate-600 px-3 py-2 hover:bg-slate-700"
                      >
                        Change Plan
                      </Button>
                      <Button
                        type="button"
                        onClick={() => setConfirmTarget(org)}
                        className={
                          org.status === "ACTIVE"
                            ? "bg-red-600 px-3 py-2 hover:bg-red-700"
                            : "bg-[#0E6B6E] px-3 py-2 hover:bg-teal-800"
                        }
                      >
                        {org.status === "ACTIVE" ? "Suspend" : "Reactivate"}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </>
      )}

      <Modal
        open={Boolean(planTarget)}
        title={`Change Plan — ${planTarget?.name ?? ""}`}
        onClose={() => setPlanTarget(null)}
      >
        <form onSubmit={updatePlan} className="space-y-4">
          <p className="text-sm text-slate-600">
            Choose the plan for this company. Setting a company back to TRIAL starts a fresh
            14-day trial; paid plans remove the trial expiry.
          </p>
          <label className="block text-sm font-medium text-slate-700" htmlFor="org-plan">
            Plan
          </label>
          <select
            id="org-plan"
            value={planValue}
            onChange={(event) => setPlanValue(event.target.value as PlanOption)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
          >
            {PLAN_OPTIONS.map((plan) => (
              <option key={plan} value={plan}>
                {plan}
              </option>
            ))}
          </select>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onClick={() => setPlanTarget(null)}
              className="bg-slate-200 text-slate-800"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={planSaving}>
              {planSaving ? "Saving..." : "Apply Plan"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={
          confirmTarget?.status === "ACTIVE"
            ? "Suspend organization?"
            : "Reactivate organization?"
        }
        description={
          confirmTarget?.status === "ACTIVE"
            ? `Suspend "${confirmTarget.name}"? All users in this company will be blocked immediately until reactivated.`
            : `Reactivate "${confirmTarget?.name ?? ""}" and restore user access?`
        }
        confirmLabel={confirmTarget?.status === "ACTIVE" ? "Confirm Suspend" : "Confirm Reactivate"}
        onConfirm={() => void confirmStatusChange()}
        onClose={() => setConfirmTarget(null)}
      />
    </section>
  );
}
