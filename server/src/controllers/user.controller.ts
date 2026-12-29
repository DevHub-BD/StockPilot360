{}
import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { getPool } from "../config/db";
import {
  canAssignRole,
  canGrantPermissions,
  getRolePermissions,
  isPermission,
  isSystemRole,
  SYSTEM_ROLES,
} from "../lib/rbac";
import { recordDenied } from "../services/audit";
import { isCustomRoleInUse } from "../lib/role-usage";

export async function getCurrentUser(request: Request, response: Response) {
  const user = request.auth;
  if (!user) {
    response.status(401).json({ code: "UNAUTHORIZED", message: "Please sign in." });
    return;
  }

  response.json({
    id: user.userId,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    organizationId: user.organizationId,
    organizationName: user.organizationName,
    permissions: user.permissions,
  });
}

export async function listOrganizationUsers(
  request: Request,
  response: Response,
) {
  const organizationId = request.auth?.organizationId;
  if (!organizationId) {
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "A tenant user is required.",
    });
    return;
  }

  const result = await getPool().query(
    `SELECT id, name, email, role, status, "createdAt"
     FROM "user"
     WHERE "organizationId" = $1
     ORDER BY name, id`,
    [organizationId],
  );
  response.json({ users: result.rows });
}

export async function listRoles(request: Request, response: Response) {
  const actor = request.auth;
  if (!actor?.organizationId) {
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "A tenant user is required.",
    });
    return;
  }

  const systemRoles = SYSTEM_ROLES
    .filter((role) => role !== "SUPER_ADMIN")
    .map((role) => {
      const permissions = getRolePermissions(role);
      return {
        id: role,
        name: role,
        permissions,
        assignable: canAssignRole(actor.role, actor.permissions, role, permissions),
      };
    })
    .filter((role) => role.assignable);

  const customRoles = await getPool().query<{
    id: string;
    name: string;
    permissions: string[];
    isActive: boolean;
  }>(
    `SELECT id, name, permissions, "isActive"
     FROM organization_role
     WHERE "organizationId" = $1
     ORDER BY name`,
    [actor.organizationId],
  );

  response.json({
    roles: [
      ...systemRoles,
      ...customRoles.rows.map((role) => ({
        ...role,
        assignable: role.isActive &&
          canAssignRole(actor.role, actor.permissions, role.id, role.permissions),
      })),
    ],
    permissionCatalog: actor.permissions.filter((permission) =>
      isPermission(permission) &&
      !permission.startsWith("platform:") &&
      permission !== "organisation:suspend",
    ),
  });
}

export async function addOrganizationUser(
  request: Request,
  response: Response,
) {
  const actor = request.auth;
  const email = request.body?.email;
  const role = request.body?.role;

  if (
    !actor?.organizationId ||
    typeof email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof role !== "string"
  ) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Provide a valid registered account email and tenant role.",
    });
    return;
  }
  if (role === "SUPER_ADMIN") {
    await recordDenied(request, "user:add_to_organization", "user:create", {
      attemptedRole: role,
    });
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "Platform roles cannot be assigned to tenant users.",
    });
    return;
  }

  let permissions: readonly string[] = [];
  if (isSystemRole(role)) {
    permissions = getRolePermissions(role);
  } else {
    const customRole = await getPool().query<{ permissions: string[] }>(
      `SELECT permissions FROM organization_role
       WHERE id = $1 AND "organizationId" = $2 AND "isActive" = true`,
      [role, actor.organizationId],
    );
    if (!customRole.rows[0]) {
      response.status(404).json({
        code: "ROLE_NOT_FOUND",
        message: "That active role does not exist in this organization.",
      });
      return;
    }
    permissions = customRole.rows[0].permissions;
  }

  if (!canAssignRole(actor.role, actor.permissions, role, permissions)) {
    await recordDenied(request, "user:add_to_organization", "user:create", {
      attemptedRole: role,
    });
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "You cannot assign a role with permissions you do not have.",
    });
    return;
  }

  const pool = getPool();
  const connection = await pool.connect();
  try {
    await connection.query("BEGIN");
    await connection.query(
      `SELECT id FROM organization WHERE id = $1 FOR UPDATE`,
      [actor.organizationId],
    );
    if (!isSystemRole(role)) {
      const currentRole = await connection.query<{ permissions: string[] }>(
        `SELECT permissions FROM organization_role
         WHERE id = $1 AND "organizationId" = $2 AND "isActive" = true
         FOR UPDATE`,
        [role, actor.organizationId],
      );
      if (!currentRole.rows[0]) {
        await connection.query("ROLLBACK");
        response.status(404).json({
          code: "ROLE_NOT_FOUND",
          message: "That active role does not exist in this organization.",
        });
        return;
      }
      if (!canAssignRole(actor.role, actor.permissions, role, currentRole.rows[0].permissions)) {
        await connection.query("ROLLBACK");
        await recordDenied(request, "user:add_to_organization", "user:create", {
          attemptedRole: role,
        });
        response.status(403).json({
          code: "PERMISSION_DENIED",
          message: "You cannot assign a role with permissions you do not have.",
        });
        return;
      }
    }
    const user = await connection.query<{ id: string; name: string }>(
      `SELECT id, name FROM "user"
       WHERE lower(email) = $1 AND status = 'ACTIVE' AND "organizationId" IS NULL
       FOR UPDATE`,
      [email.trim().toLowerCase()],
    );
    if (!user.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({
        code: "ACCOUNT_NOT_AVAILABLE",
        message: "No active, unassigned account was found for that email.",
      });
      return;
    }

    await connection.query(
      `UPDATE "user"
       SET role = $1, "organizationId" = $2, "updatedAt" = NOW()
       WHERE id = $3`,
      [role, actor.organizationId, user.rows[0].id],
    );
    await connection.query(
      `INSERT INTO audit_log
         (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'user:add_to_organization', 'user:create', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ targetUserId: user.rows[0].id, role }),
      ],
    );
    await connection.query("COMMIT");
    response.status(201).json({
      user: { id: user.rows[0].id, name: user.rows[0].name, email, role },
    });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

export async function createOrganizationRole(
  request: Request,
  response: Response,
) {
  const actor = request.auth;
  const { name, permissions } = request.body ?? {};

  if (
    !actor?.organizationId ||
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.trim().length > 80 ||
    !Array.isArray(permissions) ||
    !permissions.every((permission: unknown) => typeof permission === "string")
  ) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Provide a role name and a list of permissions.",
    });
    return;
  }

  const requestedPermissions = [...new Set(permissions as string[])];
  if (
    !requestedPermissions.every(isPermission) ||
    !canGrantPermissions(actor.permissions, requestedPermissions)
  ) {
    await recordDenied(request, "organization_role:create", "role:manage", {
      name: name.trim(),
      requestedPermissions,
    });
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "A role cannot grant permissions you do not have.",
    });
    return;
  }

  const id = randomUUID();
  const pool = getPool();
  const connection = await pool.connect();
  try {
    await connection.query("BEGIN");
    await connection.query(
      `SELECT id FROM organization WHERE id = $1 FOR UPDATE`,
      [actor.organizationId],
    );
    const result = await connection.query(
      `INSERT INTO organization_role
         (id, "organizationId", name, permissions, "updatedAt")
       VALUES ($1, $2, $3, $4::text[], NOW())
       RETURNING id, name, permissions, "isActive"`,
      [id, actor.organizationId, name.trim(), requestedPermissions],
    );
    await connection.query(
      `INSERT INTO audit_log
         (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'organization_role:create', 'role:manage', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({
          roleId: id,
          name: name.trim(),
          permissions: requestedPermissions,
        }),
      ],
    );
    await connection.query("COMMIT");
    response.status(201).json({ role: result.rows[0] });
  } catch (error) {
    await connection.query("ROLLBACK");
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      response.status(409).json({
        code: "ROLE_NAME_EXISTS",
        message: "A role with this name already exists.",
      });
      return;
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function deactivateOrganizationRole(
  request: Request,
  response: Response,
) {
  const actor = request.auth;
  const roleId = request.params.roleId;
  if (!actor?.organizationId || typeof roleId !== "string") {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "A role is required.",
    });
    return;
  }

  const pool = getPool();
  const connection = await pool.connect();
  try {
    await connection.query("BEGIN");
    await connection.query(
      `SELECT id FROM organization WHERE id = $1 FOR UPDATE`,
      [actor.organizationId],
    );
    const role = await connection.query<{ name: string }>(
      `SELECT name FROM organization_role
       WHERE id = $1 AND "organizationId" = $2 AND "isActive" = true
       FOR UPDATE`,
      [roleId, actor.organizationId],
    );
    if (!role.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({
        code: "ROLE_NOT_FOUND",
        message: "That active role does not exist in this organization.",
      });
      return;
    }

    const assigned = await connection.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM "user" WHERE role = $1`,
      [roleId],
    );
    if (Number(assigned.rows[0]?.count) > 0) {
      await connection.query("ROLLBACK");
      await recordDenied(
        request,
        "organization_role:deactivate",
        "role:manage",
        { roleId, reason: "ROLE_IN_USE" },
      );
      response.status(409).json({
        code: "ROLE_IN_USE",
        message: "Move users to another role before deactivating this role.",
      });
      return;
    }

    await connection.query(
      `UPDATE organization_role SET "isActive" = false, "updatedAt" = NOW()
       WHERE id = $1 AND "organizationId" = $2`,
      [roleId, actor.organizationId],
    );
    await connection.query(
      `INSERT INTO audit_log
         (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'organization_role:deactivate', 'role:manage', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ roleId, name: role.rows[0].name }),
      ],
    );
    await connection.query("COMMIT");
    response.json({ roleId, isActive: false });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

export async function updateOrganizationRole(
  request: Request,
  response: Response,
) {
  const actor = request.auth;
  const roleId = request.params.roleId;
  const { name, permissions } = request.body ?? {};
  if (
    !actor?.organizationId ||
    typeof roleId !== "string" ||
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.trim().length > 80 ||
    !Array.isArray(permissions) ||
    !permissions.every((permission: unknown) => typeof permission === "string")
  ) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Provide a custom role name and permission list.",
    });
    return;
  }

  const requestedPermissions = [...new Set(permissions as string[])];
  if (
    !requestedPermissions.every(isPermission) ||
    !canGrantPermissions(actor.permissions, requestedPermissions)
  ) {
    await recordDenied(request, "organization_role:update", "role:manage", {
      roleId,
      requestedPermissions,
    });
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "A role cannot grant permissions you do not have.",
    });
    return;
  }

  const pool = getPool();
  const connection = await pool.connect();
  try {
    await connection.query("BEGIN");
    await connection.query(
      `SELECT id FROM organization WHERE id = $1 FOR UPDATE`,
      [actor.organizationId],
    );
    const role = await connection.query<{ name: string }>(
      `SELECT name FROM organization_role
       WHERE id = $1 AND "organizationId" = $2 AND "isActive" = true
       FOR UPDATE`,
      [roleId, actor.organizationId],
    );
    if (!role.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({
        code: "ROLE_NOT_FOUND",
        message: "That active custom role does not exist in this organization.",
      });
      return;
    }

    const assigned = await connection.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM "user"
       WHERE role = $1 AND "organizationId" = $2`,
      [roleId, actor.organizationId],
    );
    if (isCustomRoleInUse(Number(assigned.rows[0]?.count))) {
      await connection.query("ROLLBACK");
      await recordDenied(
        request,
        "organization_role:update",
        "role:manage",
        { roleId, reason: "ROLE_IN_USE" },
      );
      response.status(409).json({
        code: "ROLE_IN_USE",
        message: "Move users to another role before editing this role.",
      });
      return;
    }

    await connection.query(
      `UPDATE organization_role
       SET name = $1, permissions = $2::text[], "updatedAt" = NOW()
       WHERE id = $3 AND "organizationId" = $4 AND "isActive" = true`,
      [name.trim(), requestedPermissions, roleId, actor.organizationId],
    );
    await connection.query(
      `INSERT INTO audit_log
         (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'organization_role:update', 'role:manage', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ roleId, name: name.trim(), permissions: requestedPermissions }),
      ],
    );
    await connection.query("COMMIT");
    response.json({ roleId, name: name.trim(), permissions: requestedPermissions });
  } catch (error) {
    await connection.query("ROLLBACK");
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      response.status(409).json({
        code: "ROLE_NAME_EXISTS",
        message: "A role with this name already exists.",
      });
      return;
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function deleteOrganizationRole(
  request: Request,
  response: Response,
) {
  const actor = request.auth;
  const roleId = request.params.roleId;
  if (!actor?.organizationId || typeof roleId !== "string") {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "A role is required.",
    });
    return;
  }

  const pool = getPool();
  const connection = await pool.connect();
  try {
    await connection.query("BEGIN");
    await connection.query(
      `SELECT id FROM organization WHERE id = $1 FOR UPDATE`,
      [actor.organizationId],
    );
    const role = await connection.query<{ name: string }>(
      `SELECT name FROM organization_role
       WHERE id = $1 AND "organizationId" = $2 FOR UPDATE`,
      [roleId, actor.organizationId],
    );
    if (!role.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({
        code: "ROLE_NOT_FOUND",
        message: "That custom role does not exist in this organization.",
      });
      return;
    }

    const assigned = await connection.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM "user" WHERE role = $1`,
      [roleId],
    );
    if (Number(assigned.rows[0]?.count) > 0) {
      await connection.query("ROLLBACK");
      await recordDenied(
        request,
        "organization_role:delete",
        "role:manage",
        { roleId, reason: "ROLE_IN_USE" },
      );
      response.status(409).json({
        code: "ROLE_IN_USE",
        message: "Move users to another role before deleting this role.",
      });
      return;
    }

    await connection.query(
      `DELETE FROM organization_role WHERE id = $1 AND "organizationId" = $2`,
      [roleId, actor.organizationId],
    );
    await connection.query(
      `INSERT INTO audit_log
         (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'organization_role:delete', 'role:manage', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ roleId, name: role.rows[0].name }),
      ],
    );
    await connection.query("COMMIT");
    response.status(204).end();
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

export async function listAuditLogs(request: Request, response: Response) {
  const organizationId = request.auth?.organizationId;
  if (!organizationId) {
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "A tenant user is required.",
    });
    return;
  }

  const result = await getPool().query(
    `SELECT a.id, a.action, a."permissionKey", a.result, a.details, a."createdAt",
            u.name AS "actorName", u.email AS "actorEmail"
     FROM audit_log a
     JOIN "user" u ON u.id = a."userId"
     WHERE a."organizationId" = $1
     ORDER BY a."createdAt" DESC
     LIMIT 100`,
    [organizationId],
  );
  response.json({ entries: result.rows });
}

export async function updateUserRole(request: Request, response: Response) {
  const actor = request.auth;
  const targetUserId = request.params.userId;
  const nextRole = request.body?.role;

  if (
    !actor?.organizationId ||
    typeof targetUserId !== "string" ||
    typeof nextRole !== "string"
  ) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "A user and role are required.",
    });
    return;
  }

  if (nextRole === "SUPER_ADMIN") {
    await recordDenied(request, "user:role_update", "role:manage", {
      targetUserId,
      attemptedRole: nextRole,
    });
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "Platform roles cannot be assigned to tenant users.",
    });
    return;
  }

  let targetPermissions: readonly string[] = [];
  if (isSystemRole(nextRole)) {
    targetPermissions = getRolePermissions(nextRole);
  } else {
    const role = await getPool().query<{ permissions: string[] }>(
      `SELECT permissions FROM organization_role
       WHERE id = $1 AND "organizationId" = $2 AND "isActive" = true`,
      [nextRole, actor.organizationId],
    );
    if (!role.rows[0]) {
      response.status(404).json({
        code: "ROLE_NOT_FOUND",
        message: "That active role does not exist in this organization.",
      });
      return;
    }
    targetPermissions = role.rows[0].permissions;
  }

  if (!canAssignRole(actor.role, actor.permissions, nextRole, targetPermissions)) {
    await recordDenied(request, "user:role_update", "role:manage", {
      targetUserId,
      attemptedRole: nextRole,
    });
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "You cannot assign a role with permissions you do not have.",
    });
    return;
  }

  const pool = getPool();
  const connection = await pool.connect();
  try {
    await connection.query("BEGIN");
    await connection.query(
      `SELECT id FROM organization WHERE id = $1 FOR UPDATE`,
      [actor.organizationId],
    );
    if (!isSystemRole(nextRole)) {
      const currentRole = await connection.query<{ permissions: string[] }>(
        `SELECT permissions FROM organization_role
         WHERE id = $1 AND "organizationId" = $2 AND "isActive" = true
         FOR UPDATE`,
        [nextRole, actor.organizationId],
      );
      if (!currentRole.rows[0]) {
        await connection.query("ROLLBACK");
        response.status(404).json({
          code: "ROLE_NOT_FOUND",
          message: "That active role does not exist in this organization.",
        });
        return;
      }
      if (!canAssignRole(actor.role, actor.permissions, nextRole, currentRole.rows[0].permissions)) {
        await connection.query("ROLLBACK");
        await recordDenied(request, "user:role_update", "role:manage", {
          targetUserId,
          attemptedRole: nextRole,
        });
        response.status(403).json({
          code: "PERMISSION_DENIED",
          message: "You cannot assign a role with permissions you do not have.",
        });
        return;
      }
    }
    const target = await connection.query<{ role: string; name: string }>(
      `SELECT role, name FROM "user"
       WHERE id = $1 AND "organizationId" = $2
       FOR UPDATE`,
      [targetUserId, actor.organizationId],
    );
    if (!target.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({
        code: "USER_NOT_FOUND",
        message: "That user does not belong to this organization.",
      });
      return;
    }

    if (target.rows[0].role === "OWNER" && nextRole !== "OWNER") {
      const owners = await connection.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM "user"
         WHERE "organizationId" = $1 AND role = 'OWNER' AND status = 'ACTIVE'`,
        [actor.organizationId],
      );
      if (Number(owners.rows[0]?.count) <= 1) {
        await connection.query("ROLLBACK");
        await recordDenied(request, "user:role_update", "role:manage", {
          targetUserId,
          attemptedRole: nextRole,
          reason: "LAST_OWNER",
        });
        response.status(409).json({
          code: "LAST_OWNER",
          message: "The organization must keep at least one active owner.",
        });
        return;
      }
    }

    await connection.query(
      `UPDATE "user" SET role = $1, "updatedAt" = NOW()
       WHERE id = $2 AND "organizationId" = $3`,
      [nextRole, targetUserId, actor.organizationId],
    );
    await connection.query(
      `INSERT INTO audit_log
         (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'user:role_update', 'role:manage', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({
          targetUserId,
          previousRole: target.rows[0].role,
          nextRole,
        }),
      ],
    );
    await connection.query("COMMIT");
    response.json({ userId: targetUserId, role: nextRole });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

export async function updateUserStatus(request: Request, response: Response) {
  const actor = request.auth;
  const targetUserId = request.params.userId;
  const status = request.body?.status;

  if (
    !actor?.organizationId ||
    typeof targetUserId !== "string" ||
    (status !== "ACTIVE" && status !== "DISABLED")
  ) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "A valid user and status are required.",
    });
    return;
  }

  if (targetUserId === actor.userId && status === "DISABLED") {
    await recordDenied(request, "user:status_update", "user:disable", {
      targetUserId,
      status,
      reason: "SELF_DISABLE",
    });
    response.status(409).json({
      code: "SELF_DISABLE",
      message: "You cannot disable your own account.",
    });
    return;
  }

  const pool = getPool();
  const connection = await pool.connect();
  try {
    await connection.query("BEGIN");
    await connection.query(
      `SELECT id FROM organization WHERE id = $1 FOR UPDATE`,
      [actor.organizationId],
    );
    const target = await connection.query<{ role: string; status: string }>(
      `SELECT role, status FROM "user"
       WHERE id = $1 AND "organizationId" = $2
       FOR UPDATE`,
      [targetUserId, actor.organizationId],
    );
    if (!target.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({
        code: "USER_NOT_FOUND",
        message: "That user does not belong to this organization.",
      });
      return;
    }

    if (target.rows[0].role === "OWNER" && status === "DISABLED") {
      const owners = await connection.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM "user"
         WHERE "organizationId" = $1 AND role = 'OWNER' AND status = 'ACTIVE'`,
        [actor.organizationId],
      );
      if (Number(owners.rows[0]?.count) <= 1) {
        await connection.query("ROLLBACK");
        await recordDenied(request, "user:status_update", "user:disable", {
          targetUserId,
          status,
          reason: "LAST_OWNER",
        });
        response.status(409).json({
          code: "LAST_OWNER",
          message: "The organization must keep at least one active owner.",
        });
        return;
      }
    }

    await connection.query(
      `UPDATE "user" SET status = $1, "updatedAt" = NOW()
       WHERE id = $2 AND "organizationId" = $3`,
      [status, targetUserId, actor.organizationId],
    );
    if (status === "DISABLED") {
      await connection.query(
        `DELETE FROM "session" WHERE "userId" = $1`,
        [targetUserId],
      );
    }
    await connection.query(
      `INSERT INTO audit_log
         (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'user:status_update', 'user:disable', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ targetUserId, status }),
      ],
    );
    await connection.query("COMMIT");
    response.json({ userId: targetUserId, status });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}