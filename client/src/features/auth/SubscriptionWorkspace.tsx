"use client";

import { useCallback, useEffect, useState } from "react";
import Skeleton from "@/components/ui/Skeleton";
import { getSubscription, type SubscriptionInfo } from "@/lib/api/subscription.api";
import { formatDate } from "@/lib/formatters";

export default function SubscriptionWorkspace() {
  const [data, setData] = useState<SubscriptionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await getSubscription());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load subscription details.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getSubscription()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Unable to load subscription details.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-36 w-full rounded-xl" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div role="alert" className="flex items-center justify-between rounded-xl bg-red-50 p-5 text-sm text-red-700">
        <span>{error || "Unable to load subscription details."}</span>
        <button type="button" onClick={() => void loadData()} className="font-semibold underline">
          Retry
        </button>
      </div>
    );
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Subscription &amp; Plan</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {data.organizationName} plan, trial window and account status.
        </p>
      </div>

      {data.expired && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-semibold">Trial expired</p>
          <p className="mt-1">
            {data.message ?? "Business work is blocked until the plan is renewed."}
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Plan</p>
          <p className="mt-2 text-2xl font-bold text-[#0B3D66] dark:text-white">{data.plan}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Account Status</p>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{data.status}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Trial Ends</p>
          <p className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
            {data.trialEndsAt ? formatDate(data.trialEndsAt) : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Days Left</p>
          <p className="mt-2 text-2xl font-bold text-[#0E6B6E]">
            {data.trialDaysLeft === null ? "—" : data.trialDaysLeft}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        {data.canManageSubscription ? (
          <p>
            Need a paid plan or a trial extension? Contact the StockPilot 360 platform
            administrator to upgrade this company account. Only the Owner can request
            subscription changes.
          </p>
        ) : (
          <p>
            Subscription upgrades are managed by the company Owner. Ask your Owner to
            contact the platform administrator.
          </p>
        )}
      </div>
    </section>
  );
}
