import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { getPool } from "../config/db";
import {
  canAssignRole,
  getRolePermissions,
  isPermission,
  isSystemRole,
} from "../lib/rbac";
import { recordDenied } from "../services/audit";

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const INVITE_IDENTIFIER_PREFIX = "org-invite:";

interface InvitePayload {
  email: string;
  role: string;
  organizationId: string;
  invitedBy: string;
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function inviteIdentifier(token: string) {
  return `${INVITE_IDENTIFIER_PREFIX}${hashToken(token)}`;
}

function parseInvitePayload(value: string): InvitePayload | null {
  try {
    const parsed = JSON.parse(value) as Partial<InvitePayload>;
    if (
      typeof parsed.email !== "string" ||
      typeof parsed.role !== "string" ||
      typeof parsed.organizationId !== "string" ||
      typeof parsed.invitedBy !== "string"
    ) {
      return null;
    }
    return {
      email: parsed.email,
      role: parsed.role,
      organizationId: parsed.organizationId,
      invitedBy: parsed.invitedBy,
    };
  } catch {
    return null;
  }
}

async function resolveRolePermissions(
  organizationId: string,
  role: string,
): Promise<{ permissions: readonly string[]; valid: boolean }> {
  if (isSystemRole(role)) {
    if (role === "SUPER_ADMIN") return { permissions: [], valid: false };
    return { permissions: getRolePermissions(role), valid: true };
  }
  const customRole = await getPool().query<{ permissions: string[] }>(
    `SELECT permissions FROM organization_role
     WHERE id = $1 AND "organizationId" = $2 AND "isActive" = true`,
    [role, organizationId],
  );
  if (!customRole.rows[0]) return { permissions: [], valid: false };
  return {
    permissions: customRole.rows[0].permissions.filter(isPermission),
    valid: true,
  };
}

export async function inviteOrganizationUser(
  request: Request,
  response: Response,
) {
  const actor = request.auth;
  const rawEmail = request.body?.email;
  const role = request.body?.role;

  if (
    !actor?.organizationId ||
    typeof rawEmail !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail.trim()) ||
    typeof role !== "string" ||
    !role
  ) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Provide a valid email address and role.",
    });
    return;
  }

  const email = rawEmail.trim().toLowerCase();

  if (role === "SUPER_ADMIN") {
    await recordDenied(request, "user:invite", "user:create", {
      attemptedRole: role,
      email,
    });
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "Platform roles cannot be assigned to tenant users.",
    });
    return;
  }

  const resolvedRole = await resolveRolePermissions(actor.organizationId, role);
  if (!resolvedRole.valid) {
    response.status(404).json({
      code: "ROLE_NOT_FOUND",
      message: "That active role does not exist in this organization.",
    });
    return;
  }
  if (!canAssignRole(actor.role, actor.permissions, role, resolvedRole.permissions)) {
    await recordDenied(request, "user:invite", "user:create", {
      attemptedRole: role,
      email,
    });
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "You cannot assign a role with permissions you do not have.",
    });
    return;
  }

  const pool = getPool();
  const existing = await pool.query<{
    id: string;
    name: string;
    role: string;
    status: string;
    organizationId: string | null;
  }>(
    `SELECT id, name, role, status, "organizationId"
     FROM "user"
     WHERE lower(email) = $1`,
    [email],
  );

  if (existing.rows[0]) {
    const user = existing.rows[0];
    if (user.role === "SUPER_ADMIN") {
      await recordDenied(request, "user:invite", "user:create", {
        attemptedRole: role,
        email,
        reason: "PLATFORM_ACCOUNT_TARGET",
      });
      response.status(403).json({
        code: "PERMISSION_DENIED",
        message: "A platform administrator account cannot be added to a company.",
      });
      return;
    }
    if (user.organizationId === actor.organizationId) {
      response.status(409).json({
        code: "ORGANIZATION_EXISTS",
        message: "This user already belongs to your organization.",
      });
      return;
    }
    if (user.organizationId) {
      response.status(409).json({
        code: "EMAIL_IN_USE",
        message: "This email already belongs to another organization.",
      });
      return;
    }
    if (user.status !== "ACTIVE") {
      response.status(409).json({
        code: "ACCOUNT_NOT_AVAILABLE",
        message: "This account is disabled. Ask an admin to reactivate it.",
      });
      return;
    }

    const connection = await pool.connect();
    try {
      await connection.query("BEGIN");
      await connection.query(
        `SELECT id FROM organization WHERE id = $1 FOR UPDATE`,
        [actor.organizationId],
      );
      const updated = await connection.query<{ id: string }>(
        `UPDATE "user"
         SET role = $1, "organizationId" = $2, "updatedAt" = NOW()
         WHERE id = $3 AND "organizationId" IS NULL AND status = 'ACTIVE'
         RETURNING id`,
        [role, actor.organizationId, user.id],
      );
      if (!updated.rows[0]) {
        await connection.query("ROLLBACK");
        response.status(409).json({
          code: "ACCOUNT_NOT_AVAILABLE",
          message: "This account is no longer available.",
        });
        return;
      }
      await connection.query(
        `INSERT INTO audit_log
           (id, "organizationId", "userId", action, "permissionKey", result, details)
         VALUES ($1, $2, $3, 'user:invite_add_existing', 'user:create', 'ALLOWED', $4::jsonb)`,
        [
          randomUUID(),
          actor.organizationId,
          actor.userId,
          JSON.stringify({ targetUserId: user.id, role, email }),
        ],
      );
      await connection.query("COMMIT");
      response.status(201).json({
        added: true,
        user: { id: user.id, name: user.name, email, role },
      });
    } catch (error) {
      await connection.query("ROLLBACK");
      throw error;
    } finally {
      connection.release();
    }
    return;
  }

  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS);
  const payload: InvitePayload = {
    email,
    role,
    organizationId: actor.organizationId,
    invitedBy: actor.userId,
  };

  const connection = await pool.connect();
  try {
    await connection.query("BEGIN");
    await connection.query(
      `INSERT INTO verification
         (id, identifier, value, "expiresAt", "updatedAt")
       VALUES ($1, $2, $3, $4, NOW())`,
      [
        randomUUID(),
        inviteIdentifier(token),
        JSON.stringify(payload),
        expiresAt,
      ],
    );
    await connection.query(
      `INSERT INTO audit_log
         (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'user:invite', 'user:create', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ email, role, expiresAt: expiresAt.toISOString() }),
      ],
    );
    await connection.query("COMMIT");
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }

  response.status(201).json({
    invited: true,
    email,
    role,
    expiresAt: expiresAt.toISOString(),
    invitePath: `/accept-invite?token=${token}`,
  });
}

export async function getInvite(request: Request, response: Response) {
  const token = request.params.token;
  if (typeof token !== "string" || token.length < 32) {
    response.status(404).json({
      code: "INVITE_INVALID",
      message: "This invitation link is invalid or has expired.",
    });
    return;
  }

  const identifier = inviteIdentifier(token);
  const result = await getPool().query<{
    value: string;
    expiresAt: Date;
  }>(
    `SELECT value, "expiresAt"
     FROM verification
     WHERE identifier = $1
     ORDER BY "createdAt" DESC
     LIMIT 1`,
    [identifier],
  );
  const row = result.rows[0];
  const payload = row ? parseInvitePayload(row.value) : null;
  if (
    !row ||
    !payload ||
    new Date(row.expiresAt).getTime() < Date.now()
  ) {
    response.status(404).json({
      code: "INVITE_INVALID",
      message: "This invitation link is invalid or has expired.",
    });
    return;
  }

  const organization = await getPool().query<{ name: string }>(
    `SELECT name FROM organization WHERE id = $1`,
    [payload.organizationId],
  );
  if (!organization.rows[0]) {
    response.status(404).json({
      code: "INVITE_INVALID",
      message: "This invitation link is invalid or has expired.",
    });
    return;
  }

  response.json({
    email: payload.email,
    role: payload.role,
    organizationName: organization.rows[0].name,
    expiresAt: new Date(row.expiresAt).toISOString(),
  });
}

export async function acceptInvite(request: Request, response: Response) {
  const token = request.params.token;
  const name = typeof request.body?.name === "string" ? request.body.name.trim() : "";
  const password = request.body?.password;

  if (
    typeof token !== "string" ||
    token.length < 32 ||
    name.length < 2 ||
    name.length > 80 ||
    typeof password !== "string" ||
    password.length < 8 ||
    password.length > 128
  ) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message:
        "Provide your name and a password between 8 and 128 characters.",
    });
    return;
  }

  const identifier = inviteIdentifier(token);
  const pool = getPool();
  const inviteResult = await pool.query<{
    id: string;
    value: string;
    expiresAt: Date;
  }>(
    `SELECT id, value, "expiresAt"
     FROM verification
     WHERE identifier = $1
     ORDER BY "createdAt" DESC
     LIMIT 1`,
    [identifier],
  );
  const inviteRow = inviteResult.rows[0];
  const payload = inviteRow ? parseInvitePayload(inviteRow.value) : null;
  if (
    !inviteRow ||
    !payload ||
    new Date(inviteRow.expiresAt).getTime() < Date.now()
  ) {
    response.status(404).json({
      code: "INVITE_INVALID",
      message: "This invitation link is invalid or has expired.",
    });
    return;
  }

  const organization = await pool.query<{ id: string; name: string; status: string }>(
    `SELECT id, name, status FROM organization WHERE id = $1`,
    [payload.organizationId],
  );
  if (!organization.rows[0] || organization.rows[0].status !== "ACTIVE") {
    response.status(404).json({
      code: "INVITE_INVALID",
      message: "This invitation link is invalid or the company is unavailable.",
    });
    return;
  }

  const resolvedRole = await resolveRolePermissions(
    payload.organizationId,
    payload.role,
  );
  if (!resolvedRole.valid) {
    response.status(400).json({
      code: "INVITE_INVALID",
      message: "The role for this invitation is no longer available.",
    });
    return;
  }

  const existingUser = await pool.query<{ id: string }>(
    `SELECT id FROM "user" WHERE lower(email) = $1`,
    [payload.email],
  );
  if (existingUser.rows[0]) {
    response.status(409).json({
      code: "EMAIL_IN_USE",
      message: "An account with this email already exists.",
    });
    return;
  }

  const authBaseUrl = process.env.BETTER_AUTH_URL?.replace(/\/$/, "");
  if (!authBaseUrl) {
    throw new Error("BETTER_AUTH_URL is required to accept invitations.");
  }

  let signUpResponse: globalThis.Response;
  try {
    signUpResponse = await fetch(`${authBaseUrl}/api/auth/sign-up/email`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: authBaseUrl,
      },
      body: JSON.stringify({ email: payload.email, password, name }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    response.status(503).json({
      code: "AUTH_SERVICE_UNAVAILABLE",
      message: "Authentication service is temporarily unavailable.",
    });
    return;
  }

  if (!signUpResponse.ok) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message:
        "Could not create your account. Check the password requirements and try again.",
    });
    return;
  }

  const signUpBody = (await signUpResponse.json().catch(() => null)) as
    | { user?: { id?: string } }
    | null;
  let newUserId = signUpBody?.user?.id;
  if (!newUserId) {
    const created = await pool.query<{ id: string }>(
      `SELECT id FROM "user" WHERE lower(email) = $1`,
      [payload.email],
    );
    newUserId = created.rows[0]?.id;
  }
  if (!newUserId) {
    response.status(500).json({
      code: "INTERNAL_SERVER_ERROR",
      message: "The account was created but could not be linked to the invitation.",
    });
    return;
  }

  const connection = await pool.connect();
  try {
    await connection.query("BEGIN");
    await connection.query(
      `UPDATE "user"
       SET role = $1, "organizationId" = $2, status = 'ACTIVE', name = $3, "updatedAt" = NOW()
       WHERE id = $4`,
      [payload.role, payload.organizationId, name, newUserId],
    );
    await connection.query(
      `DELETE FROM verification WHERE identifier = $1`,
      [identifier],
    );
    await connection.query(
      `INSERT INTO audit_log
         (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'user:invite_accept', 'user:create', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        payload.organizationId,
        newUserId,
        JSON.stringify({ email: payload.email, role: payload.role, invitedBy: payload.invitedBy }),
      ],
    );
    await connection.query("COMMIT");
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }

  response.status(201).json({
    accepted: true,
    email: payload.email,
    organizationName: organization.rows[0].name,
  });
}
