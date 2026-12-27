import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { getPool } from "../config/db";

export async function listOrganizations(_request: Request, response: Response) {
  const result = await getPool().query(
    `SELECT id, name, slug, type, status, "createdAt"
     FROM organization
     ORDER BY "createdAt" DESC`,
  );
  response.json({ organizations: result.rows });
}

export async function updateOrganizationStatus(
  request: Request,
  response: Response,
) {
  const organizationId = request.params.organizationId;
  const status = request.body?.status;
  const actor = request.auth;

  if (
    typeof organizationId !== "string" ||
    (status !== "ACTIVE" && status !== "SUSPENDED") ||
    !actor
  ) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Provide a valid organization and status.",
    });
    return;
  }

  const pool = getPool();
  const connection = await pool.connect();
  try {
    await connection.query("BEGIN");
    const result = await connection.query<{ status: string }>(
      `UPDATE organization SET status = $1, "updatedAt" = NOW()
       WHERE id = $2 RETURNING status`,
      [status, organizationId],
    );
    if (!result.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({
        code: "ORGANIZATION_NOT_FOUND",
        message: "Organization not found.",
      });
      return;
    }
    await connection.query(
      `INSERT INTO audit_log
         (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'platform:organization_status', 'platform:suspend', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        organizationId,
        actor.userId,
        JSON.stringify({ status }),
      ],
    );
    await connection.query("COMMIT");
    response.json({ organizationId, status });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}
