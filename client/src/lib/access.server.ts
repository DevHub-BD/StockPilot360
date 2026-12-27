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
) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      role: true,
      status: true,
      organizationId: true,
      organization: { select: { status: true } },
    },
  });

  if (!user || user.status !== "ACTIVE") redirect("/login");
  if (user.organizationId && user.organization?.status !== "ACTIVE") {
    redirect("/login");
  }

  if (platformOnly) {
    return user.role === "SUPER_ADMIN" && user.organizationId === null;
  }

  if (user.role === "SUPER_ADMIN") {
    if (user.organizationId !== null) redirect("/login");
    redirect("/admin");
  }
  if (!user.organizationId) redirect("/onboarding");

  let permissions = [...getRolePermissions(user.role)];
  if (!permissions.length) {
    const role = await prisma.organizationRole.findFirst({
      where: {
        id: user.role,
        organizationId: user.organizationId,
        isActive: true,
      },
      select: { permissions: true },
    });
    permissions = role?.permissions.filter(isPermission) ?? [];
  }

  return permission === undefined || permissions.includes(permission);
}
