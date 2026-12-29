
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

import {
  getRolePermissions,
  isPermission,
  type Permission,
} from "@/lib/permissions";

export async function getPageAccess(
  permission?: Permission,
  platformOnly = false,
): Promise<boolean> {
  // 1. Authenticate user
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  // 2. Fetch user information
  const user = await prisma.user.findUnique({
    where: {
      id: session.user.id,
    },
    select: {
      id: true,
      role: true,
      status: true,
      organizationId: true,
      organization: {
        select: {
          status: true,
          plan: true,
          trialEndsAt: true,
        },
      },
    },
  });

  // 3. Validate user status
  if (!user || user.status !== "ACTIVE") {
    redirect("/login");
  }

  // 4. Validate organization status
  if (
    user.organizationId !== null &&
    user.organization?.status !== "ACTIVE"
  ) {
    redirect("/login");
  }

  // 5. Check subscription trial
  const trialExpired =
    user.organizationId !== null &&
    user.organization?.plan === "TRIAL" &&
    user.organization.trialEndsAt !== null &&
    user.organization.trialEndsAt.getTime() < Date.now();

  if (trialExpired && permission !== "subscription:view") {
    if (user.role === "OWNER") {
      redirect("/subscription");
    }

    return false;
  }

  // 6. Platform-only access
  if (platformOnly) {
    return (
      user.role === "SUPER_ADMIN" &&
      user.organizationId === null
    );
  }

  // 7. Super admin routing
  if (user.role === "SUPER_ADMIN") {
    if (user.organizationId !== null) {
      redirect("/login");
    }

    redirect("/platform/dashboard");
  }

  // 8. Organization validation
  if (!user.organizationId) {
    redirect("/onboarding");
  }

  // 9. Get predefined role permissions
  let permissions = [...getRolePermissions(user.role)];

  // 10. Get custom role permissions
  if (permissions.length === 0) {
    const role = await prisma.organizationRole.findFirst({
      where: {
        id: user.role,
        organizationId: user.organizationId,
        isActive: true,
      },
      select: {
        permissions: true,
      },
    });

    permissions =
      role?.permissions.filter(isPermission) ?? [];
  }

  // 11. Check requested permission
  return (
    permission === undefined ||
    permissions.includes(permission)
  );
}
