import type { NextFunction, Request, Response } from "express";
import { getPool } from "../config/db";
import { getRolePermissions, isPermission } from "../lib/rbac";
import { resolveSessionUserId } from "../lib/session";
import { recordDenied } from "../services/audit";

export async function authenticate(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const userId = await resolveSessionUserId(request.get("cookie"));

    if (!userId) {
      response.status(401).json({
        code: "UNAUTHORIZED",
        message: "Please sign in to continue.",
      });
      return;
    }

    const result = await getPool().query<{
      id: string;
      name: string;
      email: string;
      role: string;
      status: string;
      organizationId: string | null;
      organizationName: string | null;
      organizationStatus: string | null;
      organizationPlan: string | null;
      trialEndsAt: Date | null;
    }>(
      `SELECT u.id, u.name, u.email, u.role, u.status, u."organizationId",
              o.name AS "organizationName", o.status AS "organizationStatus",
              o.plan AS "organizationPlan", o."trialEndsAt" AS "trialEndsAt"
       FROM "user" u
       LEFT JOIN organization o ON o.id = u."organizationId"
       WHERE u.id = $1`,
      [userId],
    );
    const user = result.rows[0];

    if (!user) {
      response.status(401).json({
        code: "UNAUTHORIZED",
        message: "This account is unavailable.",
      });
      return;
    }
    if (user.status !== "ACTIVE") {
      request.auth = {
        userId: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        organizationId: user.organizationId,
        organizationName: user.organizationName,
        organizationPlan: user.organizationPlan,
        trialExpired: false,
        permissions: [],
      };
      await recordDenied(request, `${request.method} ${request.path}`, null, {
        reason: "ACCOUNT_DISABLED",
      });
      response.status(403).json({
        code: "ACCOUNT_DISABLED",
        message: "Your account is disabled. Contact your admin.",
      });
      return;
    }
    if (user.role === "SUPER_ADMIN" && user.organizationId !== null) {
      response.status(403).json({
        code: "PERMISSION_DENIED",
        message: "Platform administrator accounts cannot belong to an organization.",
      });
      return;
    }
    if (user.organizationStatus === "SUSPENDED") {
      request.auth = {
        userId: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        organizationId: user.organizationId,
        organizationName: user.organizationName,
        organizationPlan: user.organizationPlan,
        trialExpired: false,
        permissions: [],
      };
      await recordDenied(request, `${request.method} ${request.path}`, null, {
        reason: "ORGANIZATION_SUSPENDED",
      });
      response.status(403).json({
        code: "ORGANIZATION_SUSPENDED",
        message: "Your company account is suspended.",
      });
      return;
    }

    let permissions: string[] = [...getRolePermissions(user.role)];
    if (!permissions.length && user.organizationId) {
      const customRole = await getPool().query<{ permissions: string[] }>(
        `SELECT permissions
         FROM organization_role
         WHERE id = $1 AND "organizationId" = $2 AND "isActive" = true`,
        [user.role, user.organizationId],
      );
      permissions = customRole.rows[0]?.permissions
        .filter(isPermission)
        .filter((permission) =>
          !permission.startsWith("platform:") &&
          permission !== "organisation:suspend",
        ) ?? [];
    }

    const trialExpired =
      user.organizationId !== null &&
      user.organizationPlan === "TRIAL" &&
      user.trialEndsAt !== null &&
      user.trialEndsAt.getTime() < Date.now();

    request.auth = {
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      organizationId: user.organizationId,
      organizationName: user.organizationName,
      organizationPlan: user.organizationPlan,
      trialExpired,
      permissions,
    };
    next();
  } catch (error) {
    next(error);
  }
}

export async function requireTenantUser(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  if (!request.auth?.organizationId || request.auth.role === "SUPER_ADMIN") {
    if (request.auth) {
      await recordDenied(
        request,
        `${request.method} ${request.path}`,
        null,
        { reason: "TENANT_REQUIRED", role: request.auth.role },
      );
    }
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "A tenant user is required for this operation.",
    });
    return;
  }

  const requestedOrganizationId =
    request.params.organizationId ??
    request.query.organizationId ??
    request.body?.organizationId ??
    request.body?.organisationId ??
    request.body?.tenantId;

  if (requestedOrganizationId !== undefined &&
      String(requestedOrganizationId) !== request.auth.organizationId) {
    await recordDenied(
      request,
      `${request.method} ${request.path}`,
      null,
      { reason: "TENANT_MISMATCH" },
    );
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "You do not have permission to access this organization.",
    });
    return;
  }

  if (request.auth.trialExpired) {
    await recordDenied(
      request,
      `${request.method} ${request.path}`,
      null,
      { reason: "TRIAL_EXPIRED" },
    );
    response.status(403).json({
      code: "TRIAL_EXPIRED",
      message:
        "Your trial or subscription has expired. Business work is blocked until the plan is renewed.",
    });
    return;
  }

  next();
}
