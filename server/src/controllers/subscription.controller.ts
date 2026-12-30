import type { Request, Response } from "express";
import { getPool } from "../config/db";

export async function getSubscription(request: Request, response: Response) {
  const actor = request.auth;
  if (!actor?.organizationId) {
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "A tenant user is required.",
    });
    return;
  }

  if (
    actor.role !== "OWNER" &&
    !actor.permissions.includes("subscription:view")
  ) {
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "Only the Owner or Org Admin can view subscription details.",
    });
    return;
  }

  const result = await getPool().query<{
    name: string;
    plan: string;
    trialEndsAt: Date | null;
    status: string;
  }>(
    `SELECT name, plan, "trialEndsAt", status
     FROM organization
     WHERE id = $1`,
    [actor.organizationId],
  );
  const organization = result.rows[0];
  if (!organization) {
    response.status(404).json({
      code: "ORGANIZATION_NOT_FOUND",
      message: "Organization not found.",
    });
    return;
  }

  const trialEndsAt = organization.trialEndsAt
    ? new Date(organization.trialEndsAt)
    : null;
  const now = Date.now();
  const expired =
    organization.plan === "TRIAL" &&
    trialEndsAt !== null &&
    trialEndsAt.getTime() < now;
  const trialDaysLeft =
    organization.plan === "TRIAL" && trialEndsAt !== null
      ? Math.max(
          0,
          Math.ceil((trialEndsAt.getTime() - now) / (24 * 60 * 60 * 1000)),
        )
      : null;

  response.json({
    organizationName: organization.name,
    plan: organization.plan,
    status: organization.status,
    trialEndsAt: trialEndsAt ? trialEndsAt.toISOString() : null,
    trialDaysLeft,
    expired,
    canManageSubscription: actor.role === "OWNER",
    message: expired
      ? "Your trial has expired. Business work is blocked until the plan is renewed."
      : null,
  });
}
