import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { getPool } from "../config/db";

const PLANS = ["TRIAL", "STARTER", "PRO", "ENTERPRISE"] as const;
const TRIAL_ENDING_SOON_MS = 7 * 24 * 60 * 60 * 1000;

export async function listOrganizations(_request: Request, response: Response) {
  const result = await getPool().query<{
    id: string;
    name: string;
    slug: string;
    type: string;
    status: string;
    plan: string;
    trialEndsAt: Date | null;
    createdAt: Date;
  }>(
    `SELECT o.id, o.name, o.slug, o.type, o.status, o.plan, o."trialEndsAt", o."createdAt",
            ow.email AS "ownerEmail",
            (SELECT COUNT(*)::int FROM "user" u WHERE u."organizationId" = o.id) AS "userCount",
            (SELECT COUNT(*)::int FROM warehouse w WHERE w."organizationId" = o.id) AS "warehouseCount",
            (SELECT COUNT(*)::int FROM product p WHERE p."organizationId" = o.id) AS "productCount"
     FROM organization o
     LEFT JOIN "user" ow ON ow.id = o."ownerId"
     ORDER BY o."createdAt" DESC`,
  );

  const now = Date.now();
  const organizations = result.rows.map((organization) => {
    const trialEndsAt = organization.trialEndsAt
      ? new Date(organization.trialEndsAt)
      : null;
    const trialDaysLeft =
      organization.plan === "TRIAL" && trialEndsAt
        ? Math.ceil((trialEndsAt.getTime() - now) / (24 * 60 * 60 * 1000))
        : null;
    return {
      ...organization,
      trialEndsAt: trialEndsAt ? trialEndsAt.toISOString() : null,
      trialDaysLeft,
      trialExpired:
        organization.plan === "TRIAL" &&
        trialEndsAt !== null &&
        trialEndsAt.getTime() < now,
    };
  });

  const activeCount = organizations.filter((o) => o.status === "ACTIVE").length;
  const suspendedCount = organizations.filter((o) => o.status === "SUSPENDED").length;
  const trialCount = organizations.filter((o) => o.plan === "TRIAL").length;
  const trialsEndingSoon = organizations.filter((o) => {
    if (o.plan !== "TRIAL" || !o.trialEndsAt) return false;
    const endsAt = new Date(o.trialEndsAt).getTime();
    return endsAt >= now && endsAt - now <= TRIAL_ENDING_SOON_MS;
  }).length;

  response.json({
    summary: {
      total: organizations.length,
      active: activeCount,
      suspended: suspendedCount,
      trial: trialCount,
      trialsEndingSoon,
    },
    organizations,
  });
}

export async function updateOrganizationPlan(
  request: Request,
  response: Response,
) {
  const organizationId = request.params.organizationId;
  const plan = request.body?.plan;
  const trialEndsAtRaw = request.body?.trialEndsAt;
  const actor = request.auth;

  if (
    typeof organizationId !== "string" ||
    typeof plan !== "string" ||
    !(PLANS as readonly string[]).includes(plan) ||
    !actor
  ) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Provide a valid organization and plan.",
    });
    return;
  }

  let trialEndsAt: Date | null = null;
  if (plan === "TRIAL") {
    if (trialEndsAtRaw === undefined || trialEndsAtRaw === null) {
      trialEndsAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    } else if (typeof trialEndsAtRaw === "string") {
      trialEndsAt = new Date(trialEndsAtRaw);
      if (Number.isNaN(trialEndsAt.getTime())) {
        response.status(400).json({
          code: "INVALID_INPUT",
          message: "Trial end date must be a valid date.",
        });
        return;
      }
    } else {
      response.status(400).json({
        code: "INVALID_INPUT",
        message: "Trial end date must be a valid date.",
      });
      return;
    }
  }

  const pool = getPool();
  const connection = await pool.connect();
  try {
    await connection.query("BEGIN");
    const result = await connection.query<{ plan: string; trialEndsAt: Date | null }>(
      `UPDATE organization
       SET plan = $1, "trialEndsAt" = $2, "updatedAt" = NOW()
       WHERE id = $3
       RETURNING plan, "trialEndsAt"`,
      [plan, trialEndsAt, organizationId],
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
       VALUES ($1, $2, $3, 'platform:organization_plan', 'platform:plan_manage', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        organizationId,
        actor.userId,
        JSON.stringify({ plan, trialEndsAt: trialEndsAt?.toISOString() ?? null }),
      ],
    );
    await connection.query("COMMIT");
    response.json({
      organizationId,
      plan: result.rows[0].plan,
      trialEndsAt: result.rows[0].trialEndsAt
        ? new Date(result.rows[0].trialEndsAt).toISOString()
        : null,
    });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

export async function listPlatformAuditLogs(
  _request: Request,
  response: Response,
) {
  const result = await getPool().query(
    `SELECT a.id, a.action, a."permissionKey", a.result, a.details, a."createdAt",
            u.name AS "actorName", u.email AS "actorEmail",
            o.name AS "organizationName"
     FROM audit_log a
     JOIN "user" u ON u.id = a."userId"
     LEFT JOIN organization o ON o.id = a."organizationId"
     WHERE a.action LIKE 'platform:%' OR a."organizationId" IS NULL
     ORDER BY a."createdAt" DESC
     LIMIT 200`,
  );
  response.json({ entries: result.rows });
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
