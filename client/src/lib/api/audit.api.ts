import { apiClient } from "./client";

export interface AuditEntryRecord {
  id: string;
  action: string;
  permissionKey: string | null;
  result: "ALLOWED" | "DENIED";
  details: Record<string, unknown>;
  createdAt: string;
  actorName: string;
  actorEmail: string;
  organizationName?: string | null;
}

export function listAuditLogs() {
  return apiClient<{ entries: AuditEntryRecord[] }>("/api/audit");
}

export function listPlatformAuditLogs() {
  return apiClient<{ entries: AuditEntryRecord[] }>("/api/admin/audit");
}
