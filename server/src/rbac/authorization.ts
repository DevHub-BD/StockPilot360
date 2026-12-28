import { getPrismaClient } from "../lib/prisma";

export type RoleScope = "PLATFORM" | "TENANT";
export type RoleType = "SYSTEM" | "CUSTOM";

export interface RoleAssignment {
  userId: string;
  roleCode: string | null;
  roleType: RoleType;
  roleActive: boolean;
  roleScope: RoleScope;
  assignmentScope: RoleScope;
  organizationId: string | null;
  membershipOrganizationId: string | null;
  membershipRole: string | null;
  membershipStatus: "ACTIVE" | "INACTIVE" | null;
  organizationOwnerId: string | null;
  permissionKeys: readonly string[];
}

export interface AuthorizationContext {
  roleCode: string | null;
  roleType: RoleType;
  scope: RoleScope;
  organizationId: string | null;
}

export type AuthorizationDenialReason =
  | "NO_ROLE_ASSIGNMENT"
  | "ROLE_INACTIVE"
  | "MEMBERSHIP_INACTIVE"
  | "ROLE_ASSIGNMENT_MISMATCH"
  | "ROLE_SCOPE_MISMATCH"
  | "INVALID_PLATFORM_CONTEXT"
  | "INVALID_TENANT_CONTEXT"
  | "PLATFORM_PERMISSION_ON_TENANT"
  | "TENANT_PERMISSION_ON_PLATFORM"
  | "TENANT_CONTEXT_MISMATCH"
  | "MISSING_PERMISSION";

export type AuthorizationDecision =
  | { allowed: true; context: AuthorizationContext }
  | {
      allowed: false;
      reason: AuthorizationDenialReason;
      organizationId: string | null;
    };

export interface PermissionDenialAudit {
  userId: string;
  permissionKey: string;
  organizationId: string | null;
  reason: AuthorizationDenialReason;
  method: string;
  path: string;
}

export interface RbacRepository {
  findAssignment(userId: string, organizationId?: string): Promise<RoleAssignment | null>;
  writePermissionDenial(audit: PermissionDenialAudit): Promise<void>;
}

const platformPermissionKeys = new Set([
  "organisation:suspend",
  "platform:organisation_read",
  "platform:suspend",
  "platform:plan_manage",
  "platform:analytics_read",
]);

const platformContextSharedKeys = new Set([
  "subscription:view",
  "subscription:manage",
]);

export function isPlatformPermission(permissionKey: string): boolean {
  return (
    platformPermissionKeys.has(permissionKey) ||
    permissionKey.startsWith("platform:")
  );
}

export function evaluatePermission(
  assignment: RoleAssignment | null,
  permissionKey: string,
  suppliedOrganizationIds: readonly string[] = [],
): AuthorizationDecision {
  const deny = (reason: AuthorizationDenialReason): AuthorizationDecision => ({
    allowed: false,
    reason,
    organizationId:
      assignment?.roleScope === "TENANT" ? assignment.organizationId : null,
  });

  if (!assignment) {
    return deny("NO_ROLE_ASSIGNMENT");
  }

  if (!assignment.roleActive) {
    return deny("ROLE_INACTIVE");
  }

  if (assignment.membershipStatus === "INACTIVE") {
    return deny("MEMBERSHIP_INACTIVE");
  }

  if (
    assignment.roleScope !== assignment.assignmentScope ||
    (assignment.roleScope === "PLATFORM" &&
      (assignment.roleType !== "SYSTEM" || assignment.roleCode !== "SA")) ||
    (assignment.roleCode === "SA" && assignment.roleScope !== "PLATFORM") ||
    (assignment.roleType === "CUSTOM" && assignment.roleCode !== null)
  ) {
    return deny("ROLE_SCOPE_MISMATCH");
  }

  if (assignment.roleScope === "PLATFORM") {
    if (assignment.organizationId !== null) {
      return deny("INVALID_PLATFORM_CONTEXT");
    }

    if (
      !isPlatformPermission(permissionKey) &&
      !platformContextSharedKeys.has(permissionKey)
    ) {
      return deny("TENANT_PERMISSION_ON_PLATFORM");
    }

    if (!assignment.permissionKeys.includes(permissionKey)) {
      return deny("MISSING_PERMISSION");
    }

    return {
      allowed: true,
      context: {
        roleCode: assignment.roleCode,
        roleType: assignment.roleType,
        scope: "PLATFORM",
        organizationId: null,
      },
    };
  }

  if (
    !assignment.organizationId ||
    assignment.membershipOrganizationId !== assignment.organizationId
  ) {
    return deny("INVALID_TENANT_CONTEXT");
  }

  if (isPlatformPermission(permissionKey)) {
    return deny("PLATFORM_PERMISSION_ON_TENANT");
  }

  if (
    suppliedOrganizationIds.some(
      (organizationId) => organizationId !== assignment.organizationId,
    )
  ) {
    return deny("TENANT_CONTEXT_MISMATCH");
  }

  if (!assignment.permissionKeys.includes(permissionKey)) {
    return deny("MISSING_PERMISSION");
  }

  return {
    allowed: true,
    context: {
      roleCode: assignment.roleCode,
      roleType: assignment.roleType,
      scope: "TENANT",
      organizationId: assignment.organizationId,
    },
  };
}

export function canGrantPermissions(
  heldPermissionKeys: readonly string[],
  requestedPermissionKeys: readonly string[],
): boolean {
  return requestedPermissionKeys.every((key) =>
    heldPermissionKeys.includes(key),
  );
}

export class LastOwnerError extends Error {
  constructor() {
    super("The last Owner cannot be removed or demoted.");
    this.name = "LastOwnerError";
  }
}

export function assertOwnerRetained(
  currentRoleCode: string | null,
  replacementRoleCode: string | null,
  activeOwnerCount: number,
): void {
  if (
    currentRoleCode === "OW" &&
    replacementRoleCode !== "OW" &&
    activeOwnerCount <= 1
  ) {
    throw new LastOwnerError();
  }
}

const prismaRbacRepository: RbacRepository = {
  async findAssignment(userId, organizationId) {
    const assignment = await getPrismaClient().userRole.findFirst({
      where: organizationId
        ? { userId, organizationId, roleScope: "TENANT" }
        : { userId, roleScope: "PLATFORM" },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: { permission: { select: { key: true } } },
            },
          },
        },
      },
    });

    if (!assignment) {
      return null;
    }

    const membership = organizationId
      ? await getPrismaClient().organizationMembership.findUnique({
        where: {
          organizationId_userId: { organizationId, userId },
        },
        select: {
          organizationId: true,
          role: true,
          status: true,
          organization: { select: { ownerId: true } },
        },
      })
      : null;

    return {
      userId: assignment.userId,
      roleCode: assignment.role.code,
      roleType: assignment.role.type,
      roleActive: assignment.role.isActive,
      roleScope: assignment.role.scope,
      assignmentScope: assignment.roleScope,
      organizationId: assignment.organizationId,
      membershipOrganizationId:
        membership?.organizationId ?? null,
      membershipRole: membership?.role ?? null,
      membershipStatus: membership?.status ?? null,
      organizationOwnerId:
        membership?.organization.ownerId ?? null,
      permissionKeys: assignment.role.rolePermissions.map(
        (rolePermission: { permission: { key: string } }) =>
          rolePermission.permission.key,
      ),
    };
  },

  async writePermissionDenial(audit) {
    await getPrismaClient().auditLog.create({
      data: {
        userId: audit.userId,
        organizationId: audit.organizationId,
        action: "permission.denied",
        permissionKey: audit.permissionKey,
        result: "DENIED",
        details: {
          reason: audit.reason,
          method: audit.method,
          path: audit.path,
        },
      },
    });
  },
};

export class AuthorizationService {
  constructor(private readonly repository: RbacRepository = prismaRbacRepository) {}

  async authorize(
    userId: string,
    permissionKey: string,
    suppliedOrganizationIds: readonly string[] = [],
  ): Promise<AuthorizationDecision> {
    const tenantOrganizationId =
      suppliedOrganizationIds.find((organizationId) => organizationId.length > 0);
    const assignment = await this.repository.findAssignment(
      userId,
      tenantOrganizationId,
    );

    if (
      assignment &&
      assignment.roleScope === "PLATFORM" &&
      (assignment.membershipOrganizationId !== null ||
        assignment.membershipRole !== null)
    ) {
      return {
        allowed: false,
        reason: "ROLE_ASSIGNMENT_MISMATCH",
        organizationId: null,
      };
    }

    if (
      assignment &&
      assignment.roleScope === "TENANT" &&
      (assignment.userId !== userId ||
        (assignment.roleType === "SYSTEM" &&
          assignment.roleCode !== assignment.membershipRole) ||
        (assignment.roleType === "CUSTOM" && assignment.roleCode !== null) ||
        (assignment.organizationOwnerId === assignment.userId &&
          (assignment.roleType !== "SYSTEM" ||
            assignment.roleCode !== "OW" ||
            assignment.membershipRole !== "OW")) ||
        (assignment.membershipRole === "OW" &&
          assignment.organizationOwnerId !== assignment.userId))
    ) {
      return {
        allowed: false,
        reason: "ROLE_ASSIGNMENT_MISMATCH",
        organizationId: assignment.organizationId,
      };
    }

    return evaluatePermission(
      assignment,
      permissionKey,
      suppliedOrganizationIds,
    );
  }

  async auditPermissionDenial(audit: PermissionDenialAudit): Promise<void> {
    await this.repository.writePermissionDenial(audit);
  }
}

export const authorizationService = new AuthorizationService();
