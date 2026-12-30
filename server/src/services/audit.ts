import { randomUUID } from "node:crypto";
import type { Request } from "express";
import { getPool } from "../config/db";

export async function recordDenied(
  request: Request,
  action: string,
  permissionKey: string | null,
  details: Record<string, unknown>,
) {
  if (!request.auth) return;

  await getPool().query(
    `INSERT INTO audit_log
       (id, "organizationId", "userId", action, "permissionKey", result, details)
     VALUES ($1, $2, $3, $4, $5, 'DENIED', $6::jsonb)`,
    [
      randomUUID(),
      request.auth.organizationId,
      request.auth.userId,
      action,
      permissionKey,
      JSON.stringify(details),
    ],
  );
}
