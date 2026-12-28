import { randomUUID } from "node:crypto";
import { getPrismaClient } from "../lib/prisma";
import {
  OrganizationRole,
  type OrganizationType,
} from "../generated/prisma/enums";
import type { PrismaClient } from "../generated/prisma/client";
import { canGrantPermissions, isPlatformPermission } from "../rbac/authorization";
import { ApiError } from "../utils/ApiError";

type OrganizationTransactionClient = Pick<
  PrismaClient,
  | "organization"
  | "organizationMembership"
  | "userRole"
  | "role"
  | "permission"
  | "rolePermission"
  | "auditLog"
  | "user"
  | "session"
>;

const organizationSummary = {
  id: true,
  name: true,
  slug: true,
  type: true,
  email: true,
  phone: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function findOrganizationsForUser(userId: string) {
  return getPrismaClient().organization.findMany({
    where: { memberships: { some: { userId } } },
    select: {
      ...organizationSummary,
      memberships: {
        where: { userId },
        select: { role: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function findOrganizationForUser(
  organizationId: string,
  userId: string,
) {
  return getPrismaClient().organization.findFirst({
    where: {
      id: organizationId,
      memberships: { some: { userId } },
    },
    select: organizationSummary,
  });
}

export async function updateOrganization(
  actorUserId: string,
  organizationId: string,
  input: { name?: string; email?: string; phone?: string },
) {
  return getPrismaClient().$transaction(async (transaction) => {
    requireHeldPermission(
      await actorPermissionKeys(transaction, actorUserId, organizationId),
      "organisation:update",
    );
    const organization = await transaction.organization.update({
      where: { id: organizationId },
      data: input,
      select: organizationSummary,
    });
    await transaction.auditLog.create({
      data: {
        organizationId,
        userId: actorUserId,
        action: "organization.update",
        permissionKey: "organisation:update",
        result: "SUCCESS",
        details: { fields: Object.keys(input) },
      },
    });
    return organization;
  });
}

export async function findOrganizationMembers(organizationId: string) {
  return getPrismaClient().organizationMembership.findMany({
    where: { organizationId },
    select: {
      id: true,
      role: true,
      createdAt: true,
      user: {
        select: { id: true, name: true, email: true },
      },
      userRoles: {
        select: {
          role: { select: { id: true, name: true, code: true, type: true } },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function findOrganizationRoles(organizationId: string) {
  return getPrismaClient().role.findMany({
    where: {
      scope: "TENANT",
      OR: [
        { type: "SYSTEM", organizationId: null },
        { type: "CUSTOM", organizationId },
      ],
    },
    select: {
      id: true,
      code: true,
      name: true,
      type: true,
      scope: true,
      isActive: true,
      rolePermissions: {
        select: { permission: { select: { key: true } } },
      },
    },
    orderBy: { name: "asc" },
  });
}

export async function findPermissions() {
  return getPrismaClient().permission.findMany({
    select: { id: true, key: true, module: true, description: true },
    orderBy: [{ module: "asc" }, { key: "asc" }],
  });
}

export interface CreateOrganizationInput {
  name: string;
  slug: string;
  type: OrganizationType;
  email: string;
  phone: string;
}

function hasPrismaCode(error: unknown, code: string): boolean {
  return (
    error !== null &&
    typeof error === "object" &&
    "code" in error &&
    error.code === code
  );
}

async function actorPermissionKeys(
  transaction: OrganizationTransactionClient,
  userId: string,
  organizationId: string,
): Promise<string[]> {
  const [assignment, membership] = await Promise.all([
    transaction.userRole.findUnique({
      where: { userId },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: { permission: { select: { key: true } } },
            },
          },
        },
      },
    }),
    transaction.organizationMembership.findUnique({
      where: { userId },
      select: {
        organizationId: true,
        role: true,
        organization: { select: { ownerId: true } },
      },
    }),
  ]);

  if (
    !assignment ||
    !assignment.role.isActive ||
    assignment.roleScope !== "TENANT" ||
    assignment.role.scope !== "TENANT" ||
    assignment.organizationId !== organizationId ||
    membership?.organizationId !== organizationId ||
    (assignment.role.type === "SYSTEM" &&
      (assignment.role.organizationId !== null ||
        assignment.role.code !== membership.role)) ||
    (assignment.role.type === "CUSTOM" &&
      (assignment.role.organizationId !== organizationId ||
        assignment.role.code !== null ||
        membership.role === OrganizationRole.OW)) ||
    (membership.organization.ownerId === userId &&
      (assignment.role.type !== "SYSTEM" ||
        assignment.role.code !== OrganizationRole.OW ||
        membership.role !== OrganizationRole.OW)) ||
    (membership.role === OrganizationRole.OW &&
      membership.organization.ownerId !== userId)
  ) {
    throw new ApiError(403, "Active organization membership is required.");
  }

  return assignment.role.rolePermissions.map(({ permission }) => permission.key);
}

function assertCanGrant(
  actorPermissionKeys: readonly string[],
  requestedPermissionKeys: readonly string[],
): void {
  if (
    requestedPermissionKeys.some(isPlatformPermission) ||
    !canGrantPermissions(actorPermissionKeys, requestedPermissionKeys)
  ) {
    throw new ApiError(
      403,
      "You cannot grant permissions that you do not hold.",
    );
  }
}

function requireHeldPermission(
  permissionKeys: readonly string[],
  permissionKey: string,
): void {
  if (!permissionKeys.includes(permissionKey)) {
    throw new ApiError(403, "You do not have permission to do this action.");
  }
}

async function requireKnownPermissionKeys(
  transaction: OrganizationTransactionClient,
  permissionKeys: readonly string[],
): Promise<Map<string, string>> {
  const uniqueKeys = [...new Set(permissionKeys)];
  if (uniqueKeys.length !== permissionKeys.length) {
    throw new ApiError(400, "Duplicate permission keys are not allowed.");
  }

  const permissions = await transaction.permission.findMany({
    where: { key: { in: uniqueKeys } },
    select: { id: true, key: true },
  });
  if (permissions.length !== uniqueKeys.length) {
    throw new ApiError(400, "One or more permission keys are invalid.");
  }
  return new Map(permissions.map(({ id, key }) => [key, id]));
}

export async function createOrganization(
  ownerId: string,
  input: CreateOrganizationInput,
) {
  try {
    return await getPrismaClient().$transaction(async (transaction) => {
      const existingMembership =
        await transaction.organizationMembership.findUnique({
          where: { userId: ownerId },
          select: { id: true },
        });
      if (existingMembership) {
        throw new ApiError(
          409,
          "This account already belongs to an organization.",
        );
      }
      const existingRole = await transaction.userRole.findUnique({
        where: { userId: ownerId },
        select: { id: true },
      });
      if (existingRole) {
        throw new ApiError(
          409,
          "This account already has an organization role assignment.",
        );
      }

      const ownerRole = await transaction.role.findFirst({
        where: {
          code: OrganizationRole.OW,
          scope: "TENANT",
          type: "SYSTEM",
          isActive: true,
          organizationId: null,
        },
        select: { id: true },
      });
      if (!ownerRole) {
        throw new Error("The system Owner role is not configured.");
      }

      const organization = await transaction.organization.create({
        data: {
          id: randomUUID(),
          ...input,
          ownerId,
        },
        select: organizationSummary,
      });
      const membership = await transaction.organizationMembership.create({
        data: {
          id: randomUUID(),
          organizationId: organization.id,
          userId: ownerId,
          role: OrganizationRole.OW,
        },
        select: { id: true },
      });
      const userRole = await transaction.userRole.create({
        data: {
          id: randomUUID(),
          userId: ownerId,
          roleId: ownerRole.id,
          roleScope: "TENANT",
          organizationId: organization.id,
          assignedByUserId: ownerId,
        },
        select: { id: true },
      });

      await transaction.auditLog.create({
        data: {
          organizationId: organization.id,
          userId: ownerId,
          targetUserId: ownerId,
          action: "organization.onboarding.initial_owner",
          result: "SUCCESS",
          details: {
            initialRole: OrganizationRole.OW,
            transactionOutcome: "COMMITTED",
            organizationMembershipId: membership.id,
            userRoleId: userRole.id,
          },
        },
      });

      return organization;
    });
  } catch (error) {
    if (hasPrismaCode(error, "P2002")) {
      throw new ApiError(409, "Organization slug or owner already exists.");
    }
    throw error;
  }
}

export async function addOrganizationMember(
  actorUserId: string,
  organizationId: string,
  email: string,
  roleCode: OrganizationRole,
) {
  try {
    return await getPrismaClient().$transaction(async (transaction) => {
      const permissions = await actorPermissionKeys(
        transaction,
        actorUserId,
        organizationId,
      );
      requireHeldPermission(permissions, "user:create");
      const targetUser = await transaction.user.findUnique({
        where: { email },
        select: { id: true, email: true, name: true },
      });
      if (!targetUser) {
        throw new ApiError(
          404,
          "The user must register before being added to an organization.",
        );
      }
      const existingMembership =
        await transaction.organizationMembership.findUnique({
          where: { userId: targetUser.id },
          select: { id: true },
        });
      if (existingMembership) {
        throw new ApiError(409, "This user already belongs to an organization.");
      }
      const existingRole = await transaction.userRole.findUnique({
        where: { userId: targetUser.id },
        select: { id: true },
      });
      if (existingRole) {
        throw new ApiError(409, "This user already has a role assignment.");
      }

      const role = await transaction.role.findFirst({
        where: {
          code: roleCode,
          scope: "TENANT",
          type: "SYSTEM",
          organizationId: null,
          isActive: true,
        },
        include: {
          rolePermissions: {
            include: { permission: { select: { key: true } } },
          },
        },
      });
      if (!role) {
        throw new ApiError(400, "The requested system role is unavailable.");
      }
      if (roleCode === OrganizationRole.OW) {
        throw new ApiError(
          409,
          "The Owner role cannot be assigned through member creation.",
        );
      }
      assertCanGrant(
        permissions,
        role.rolePermissions.map(({ permission }) => permission.key),
      );

      const membership = await transaction.organizationMembership.create({
        data: {
          id: randomUUID(),
          organizationId,
          userId: targetUser.id,
          role: roleCode,
        },
        select: { id: true, organizationId: true, userId: true, role: true },
      });
      await transaction.userRole.create({
        data: {
          id: randomUUID(),
          userId: targetUser.id,
          roleId: role.id,
          roleScope: "TENANT",
          organizationId,
          assignedByUserId: actorUserId,
        },
      });
      await transaction.auditLog.create({
        data: {
          organizationId,
          userId: actorUserId,
          targetUserId: targetUser.id,
          action: "organization.member.add",
          permissionKey: "user:create",
          result: "SUCCESS",
          details: { roleCode },
        },
      });

      return { ...membership, user: targetUser };
    });
  } catch (error) {
    if (hasPrismaCode(error, "P2002")) {
      throw new ApiError(409, "This user already belongs to an organization.");
    }
    throw error;
  }
}

export async function removeOrganizationMember(
  actorUserId: string,
  organizationId: string,
  targetUserId: string,
): Promise<void> {
  await getPrismaClient().$transaction(async (transaction) => {
    requireHeldPermission(
      await actorPermissionKeys(transaction, actorUserId, organizationId),
      "user:disable",
    );
    const [organization, membership] = await Promise.all([
      transaction.organization.findUnique({
        where: { id: organizationId },
        select: { ownerId: true },
      }),
      transaction.organizationMembership.findFirst({
        where: { organizationId, userId: targetUserId },
        select: { id: true },
      }),
    ]);
    if (!organization || !membership) {
      throw new ApiError(404, "Organization member not found.");
    }
    if (organization.ownerId === targetUserId) {
      throw new ApiError(409, "The organization owner cannot be removed.");
    }

    await transaction.userRole.deleteMany({
      where: { userId: targetUserId, organizationId },
    });
    await transaction.organizationMembership.delete({
      where: { id: membership.id },
    });
    await transaction.session.deleteMany({ where: { userId: targetUserId } });
    await transaction.auditLog.create({
      data: {
        organizationId,
        userId: actorUserId,
        targetUserId,
        action: "organization.member.remove",
        permissionKey: "user:disable",
        result: "SUCCESS",
      },
    });
  });
}

export async function assignOrganizationMemberRole(
  actorUserId: string,
  organizationId: string,
  targetUserId: string,
  roleId: string,
) {
  await getPrismaClient().$transaction(async (transaction) => {
    const [organization, membership, role, assignment, permissions] =
      await Promise.all([
        transaction.organization.findUnique({
          where: { id: organizationId },
          select: { ownerId: true },
        }),
        transaction.organizationMembership.findFirst({
          where: { organizationId, userId: targetUserId },
        }),
        transaction.role.findFirst({
          where: {
            id: roleId,
            scope: "TENANT",
            isActive: true,
            OR: [
              { type: "SYSTEM", organizationId: null },
              { type: "CUSTOM", organizationId },
            ],
          },
          include: {
            rolePermissions: {
              include: { permission: { select: { key: true } } },
            },
          },
        }),
        transaction.userRole.findUnique({
          where: { userId: targetUserId },
          select: { organizationId: true, roleScope: true },
        }),
        actorPermissionKeys(transaction, actorUserId, organizationId),
      ]);
    requireHeldPermission(permissions, "role:manage");
    if (!organization || !membership || !role) {
      throw new ApiError(404, "Organization member or role not found.");
    }
    if (
      assignment &&
      (assignment.organizationId !== organizationId ||
        assignment.roleScope !== "TENANT")
    ) {
      throw new ApiError(409, "The member has an incompatible role assignment.");
    }
    if (
      (organization.ownerId === targetUserId &&
        (role.type !== "SYSTEM" || role.code !== OrganizationRole.OW)) ||
      (organization.ownerId !== targetUserId &&
        role.type === "SYSTEM" &&
        role.code === OrganizationRole.OW)
    ) {
      throw new ApiError(
        409,
        "The organization owner role can only be changed through an owner transfer.",
      );
    }
    if (
      membership.role === OrganizationRole.OW &&
      organization.ownerId !== targetUserId
    ) {
      throw new ApiError(
        409,
        "The membership has an inconsistent Owner role and cannot be changed.",
      );
    }
    assertCanGrant(
      permissions,
      role.rolePermissions.map(({ permission }) => permission.key),
    );

    const systemRoleCode = Object.values(OrganizationRole).find(
      (code) => code === role.code,
    );
    if (role.type === "SYSTEM" && !systemRoleCode) {
      throw new ApiError(409, "The system role has no compatible membership role.");
    }
    const legacyRole = systemRoleCode ?? membership.role;
    if (membership.role !== legacyRole) {
      await transaction.organizationMembership.update({
        where: { id: membership.id },
        data: { role: legacyRole },
      });
    }
    await transaction.userRole.upsert({
      where: { userId: targetUserId },
      create: {
        id: randomUUID(),
        userId: targetUserId,
        roleId: role.id,
        roleScope: "TENANT",
        organizationId,
        assignedByUserId: actorUserId,
      },
      update: {
        roleId: role.id,
        roleScope: "TENANT",
        organizationId,
        assignedByUserId: actorUserId,
      },
    });
    await transaction.auditLog.create({
      data: {
        organizationId,
        userId: actorUserId,
        targetUserId,
        action: "organization.member.role_assign",
        permissionKey: "role:manage",
        result: "SUCCESS",
        details: {
          previousRole: membership.role,
          roleId: role.id,
          roleName: role.name,
          roleType: role.type,
        },
      },
    });
  });
}

function rolePermissionRows(
  roleId: string,
  permissionIds: ReadonlyMap<string, string>,
  permissionKeys: readonly string[],
) {
  return permissionKeys.map((key) => {
    const permissionId = permissionIds.get(key);
    if (!permissionId) {
      throw new Error("Validated permission ID is missing.");
    }
    return { roleId, roleScope: "TENANT" as const, permissionId };
  });
}

export async function createCustomRole(
  actorUserId: string,
  organizationId: string,
  name: string,
  requestedPermissionKeys: readonly string[],
) {
  try {
    return await getPrismaClient().$transaction(async (transaction) => {
      const permissions = await actorPermissionKeys(
        transaction,
        actorUserId,
        organizationId,
      );
      requireHeldPermission(permissions, "role:manage");
      assertCanGrant(permissions, requestedPermissionKeys);
      const permissionIds = await requireKnownPermissionKeys(
        transaction,
        requestedPermissionKeys,
      );

      const role = await transaction.role.create({
        data: {
          organizationId,
          name,
          type: "CUSTOM",
          scope: "TENANT",
        },
        select: { id: true, name: true, organizationId: true },
      });
      if (requestedPermissionKeys.length > 0) {
        await transaction.rolePermission.createMany({
          data: rolePermissionRows(
            role.id,
            permissionIds,
            requestedPermissionKeys,
          ),
        });
      }
      await transaction.auditLog.create({
        data: {
          organizationId,
          userId: actorUserId,
          action: "role.create",
          permissionKey: "role:manage",
          result: "SUCCESS",
          details: {
            roleId: role.id,
            name: role.name,
            permissionKeys: [...requestedPermissionKeys],
          },
        },
      });
      return role;
    });
  } catch (error) {
    if (hasPrismaCode(error, "P2002")) {
      throw new ApiError(409, "A role with this name already exists.");
    }
    throw error;
  }
}

export async function updateCustomRolePermissions(
  actorUserId: string,
  organizationId: string,
  roleId: string,
  requestedPermissionKeys: readonly string[],
): Promise<void> {
  await getPrismaClient().$transaction(async (transaction) => {
    const [permissions, role] = await Promise.all([
      actorPermissionKeys(transaction, actorUserId, organizationId),
      transaction.role.findFirst({
        where: {
          id: roleId,
          organizationId,
          scope: "TENANT",
          type: "CUSTOM",
        },
        select: { id: true, name: true },
      }),
    ]);
    requireHeldPermission(permissions, "role:manage");
    if (!role) {
      throw new ApiError(404, "Custom role not found.");
    }
    assertCanGrant(permissions, requestedPermissionKeys);
    const permissionIds = await requireKnownPermissionKeys(
      transaction,
      requestedPermissionKeys,
    );
    await transaction.rolePermission.deleteMany({
      where: { roleId, roleScope: "TENANT" },
    });
    if (requestedPermissionKeys.length > 0) {
      await transaction.rolePermission.createMany({
        data: rolePermissionRows(roleId, permissionIds, requestedPermissionKeys),
      });
    }
    await transaction.auditLog.create({
      data: {
        organizationId,
        userId: actorUserId,
        action: "role.permissions.update",
        permissionKey: "role:manage",
        result: "SUCCESS",
        details: {
          roleId,
          roleName: role.name,
          permissionKeys: [...requestedPermissionKeys],
        },
      },
    });
  });
}