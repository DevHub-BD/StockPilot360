import { randomUUID } from "node:crypto";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { toNextJsHandler } from "better-auth/next-js";

const handlers = toNextJsHandler(auth);

export const GET = handlers.GET;

export async function POST(request: Request) {
  if (new URL(request.url).pathname.endsWith("/sign-in/email")) {
    const body = await request.clone().json().catch(() => null) as
      | { email?: unknown }
      | null;
    if (typeof body?.email === "string") {
      const user = await prisma.user.findFirst({
        where: { email: { equals: body.email.trim(), mode: "insensitive" } },
        select: {
          id: true,
          organizationId: true,
          status: true,
        },
      });
      const organization = user?.organizationId
        ? await prisma.organization.findUnique({
          where: { id: user.organizationId },
          select: { status: true },
        })
        : null;
      const blockedReason =
        user && user.status !== "ACTIVE"
          ? "ACCOUNT_DISABLED"
          : organization?.status === "SUSPENDED"
            ? "ORGANIZATION_SUSPENDED"
            : null;

      if (user && blockedReason) {
        await prisma.auditLog.create({
          data: {
            id: randomUUID(),
            userId: user.id,
            organizationId: user.organizationId,
            action: "auth:sign_in",
            result: "DENIED",
            details: { reason: blockedReason },
          },
        });
        return Response.json(
          {
            code: blockedReason,
            message: blockedReason === "ACCOUNT_DISABLED"
              ? "This account is disabled. Contact your organization owner."
              : "This organization is suspended. Contact the platform administrator.",
          },
          { status: 403 },
        );
      }

      const response = await handlers.POST(request);
      if (user && !response.ok) {
        await prisma.auditLog.create({
          data: {
            id: randomUUID(),
            userId: user.id,
            organizationId: user.organizationId,
            action: "auth:sign_in",
            result: "DENIED",
            details: {
              reason: "SIGN_IN_REJECTED",
              status: response.status,
            },
          },
        });
      }
      return response;
    }
  }

  return handlers.POST(request);
}