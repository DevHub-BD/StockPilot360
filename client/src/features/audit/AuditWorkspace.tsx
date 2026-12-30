"use client";

import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, ShieldAlert, Search } from "lucide-react";
import EmptyState from "@/components/ui/EmptyState";
import Input from "@/components/ui/Input";
import Skeleton from "@/components/ui/Skeleton";
import Table from "@/components/ui/Table";
import {
  listAuditLogs,
  listPlatformAuditLogs,
  type AuditEntryRecord,
} from "@/lib/api/audit.api";
import { formatDate } from "@/lib/formatters";
import { shouldShowEmptyState } from "@/lib/load-state";

export default function AuditWorkspace({ platform = false }: { platform?: boolean }) {
  const [entries, setEntries] = useState<AuditEntryRecord[]>([]);
  const [search, setSearch] = useState("");
  const [resultFilter, setResultFilter] = useState<"ALL" | "ALLOWED" | "DENIED">("ALL");
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const loadEntries = useCallback(
    () => (platform ? listPlatformAuditLogs() : listAuditLogs()),
    [platform],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await loadEntries();
      setEntries(res.entries);
      setLoaded(true);
    } catch (cause) {
      setLoaded(false);
      setError(cause instanceof Error ? cause.message : "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [loadEntries]);

  useEffect(() => {
    let active = true;
    loadEntries()
      .then((res) => {
        if (active) {
          setEntries(res.entries);
          setLoaded(true);
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setLoaded(false);
          setError(cause instanceof Error ? cause.message : "Failed to load audit logs.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadEntries]);

  const filtered = entries.filter((entry) => {
    if (resultFilter !== "ALL" && entry.result !== resultFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      entry.action.toLowerCase().includes(q) ||
      entry.actorName.toLowerCase().includes(q) ||
      entry.actorEmail.toLowerCase().includes(q) ||
      (entry.permissionKey ?? "").toLowerCase().includes(q) ||
      (entry.organizationName ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {platform ? "Platform Audit Log" : "Audit Log"}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {platform
            ? "Platform-level actions and denials (latest 200 events). Tenant business data is not shown."
            : "Security, RBAC, and operational history recorded for your organization (latest 100 events)."}
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by action, actor, or permission..."
            className="pl-9 py-2.5"
          />
        </div>
        <select
          value={resultFilter}
          onChange={(e) => setResultFilter(e.target.value as "ALL" | "ALLOWED" | "DENIED")}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
        >
          <option value="ALL">All results</option>
          <option value="ALLOWED">Allowed</option>
          <option value="DENIED">Denied</option>
        </select>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between rounded-lg bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => void loadData()} className="font-semibold underline">Retry</button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
        </div>
      ) : !loaded ? null : shouldShowEmptyState(loading, loaded, filtered.length) ? (
        <EmptyState
          title="No audit events found"
          description="Try clearing filters, or perform actions in your workspace to generate audit entries."
        />
      ) : (
        <Table
          headers={
            platform
              ? ["Date", "Action", "Permission", "Actor", "Organization", "Result", "Details"]
              : ["Date", "Action", "Permission", "Actor", "Result", "Details"]
          }
        >
          {filtered.map((entry) => (
            <tr key={entry.id} className="border-t border-slate-100 bg-white">
              <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{formatDate(entry.createdAt)}</td>
              <td className="px-4 py-3 font-medium text-slate-900">{entry.action}</td>
              <td className="px-4 py-3 text-xs text-slate-600">{entry.permissionKey ?? "—"}</td>
              <td className="px-4 py-3 text-xs">
                <div className="font-medium text-slate-900">{entry.actorName}</div>
                <div className="text-slate-500">{entry.actorEmail}</div>
              </td>
              {platform && (
                <td className="px-4 py-3 text-xs text-slate-600">
                  {entry.organizationName ?? "Platform"}
                </td>
              )}
              <td className="px-4 py-3">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    entry.result === "ALLOWED"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-red-50 text-red-700"
                  }`}
                >
                  {entry.result === "ALLOWED" ? <ShieldCheck size={12} /> : <ShieldAlert size={12} />}
                  {entry.result}
                </span>
              </td>
              <td className="max-w-xs truncate px-4 py-3 text-xs text-slate-500">
                {JSON.stringify(entry.details)}
              </td>
            </tr>
          ))}
        </Table>
      )}
    </section>
  );
}
