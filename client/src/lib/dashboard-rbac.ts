import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";

export interface DashboardPermissionContext {
  organizationId: string;
  organizationName: string;
  roleCode: string;
  roleName: string;
  permissionKeys: string[];
  legacyMembershipRole: string;
}

export type DashboardContextResult =
  | { status: "OK"; context: DashboardPermissionContext }
  | { status: "NO_SESSION" }
  | { status: "NO_MEMBERSHIP" }
  | { status: "NO_USER_ROLE" }
  | { status: "RBAC_SCHEMA_NOT_READY" }
  | { status: "INACTIVE_ROLE" }
  | { status: "ROLE_MISMATCH"; message: string }
  | { status: "INVALID_SCOPE"; message: string };

export async function resolveDashboardContext(
  userId: string,
): Promise<DashboardContextResult> {
  const membership = await prisma.organizationMembership.findUnique({
    where: { userId },
    include: {
      organization: {
        select: { id: true, name: true, ownerId: true },
      },
    },
  });

  if (!membership) {
    return { status: "NO_MEMBERSHIP" };
  }

  let userRole: Awaited<ReturnType<typeof findUserRole>>;
  try {
    userRole = await findUserRole(userId);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2021" &&
      error.meta?.modelName === "UserRole"
    ) {
      return { status: "RBAC_SCHEMA_NOT_READY" };
    }

    throw error;
  }

  if (!userRole) {
    return { status: "NO_USER_ROLE" };
  }

  if (!userRole.role.isActive) {
    return { status: "INACTIVE_ROLE" };
  }

  if (
    userRole.roleScope !== "TENANT" ||
    userRole.role.scope !== "TENANT" ||
    userRole.organizationId !== membership.organizationId
  ) {
    return {
      status: "INVALID_SCOPE",
      message: "The server could not resolve a valid tenant role.",
    };
  }

  if (
    userRole.role.code !== membership.role ||
    (membership.organization.ownerId === userId &&
      membership.role !== "OW") ||
    (membership.role === "OW" &&
      membership.organization.ownerId !== userId)
  ) {
    return {
      status: "ROLE_MISMATCH",
      message: "The organization membership and UserRole assignment conflict.",
    };
  }

  return {
    status: "OK",
    context: {
      organizationId: membership.organizationId,
      organizationName: membership.organization.name,
      roleCode: membership.role,
      roleName: userRole.role.name,
      permissionKeys: userRole.role.rolePermissions.map(
        ({ permission }) => permission.key,
      ),
      legacyMembershipRole: membership.role,
    },
  };
}

async function findUserRole(userId: string) {
  return prisma.userRole.findUnique({
    where: { userId },
    include: {
      role: {
        include: {
          rolePermissions: {
            include: {
              permission: { select: { key: true } },
            },
          },
        },
      },
    },
  });
}
