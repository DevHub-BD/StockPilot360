import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { OrganizationRole, Prisma } from "@/generated/prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { organizationSchema } from "@/lib/validation/organization.schema";

export async function POST(request: Request) {
  let session: Awaited<ReturnType<typeof auth.api.getSession>>;
  try {
    session = await auth.api.getSession({
      headers: await headers(),
    });
  } catch (error) {
    console.error("Organization onboarding session lookup failed.", error);
    return NextResponse.json(
      { message: "Unable to verify your session. Please try again." },
      { status: 500 },
    );
  }

  if (!session?.user?.id) {
    return NextResponse.json(
      { message: "Authentication required." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const parsed = organizationSchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (typeof field === "string" && !fieldErrors[field]) {
        fieldErrors[field] = issue.message;
      }
    }

    return NextResponse.json(
      { message: "Please correct the organization details.", fieldErrors },
      { status: 400 },
    );
  }

  try {
    const organization = await prisma.$transaction(async (transaction) => {
      const existingMembership =
        await transaction.organizationMembership.findUnique({
          where: { userId: session.user.id },
          select: { id: true },
        });

      if (existingMembership) {
        return null;
      }

      const createdOrganization = await transaction.organization.create({
        data: {
          id: randomUUID(),
          ...parsed.data,
          ownerId: session.user.id,
        },
      });

      const membership = await transaction.organizationMembership.create({
        data: {
          id: randomUUID(),
          organizationId: createdOrganization.id,
          userId: session.user.id,
          role: OrganizationRole.OW,
        },
      });

      const ownerRole = await transaction.role.findFirst({
        where: {
          code: OrganizationRole.OW,
          scope: "TENANT",
          type: "SYSTEM",
          isActive: true,
        },
        select: { id: true },
      });

      if (!ownerRole) {
        throw new Error("Fixed OW role is missing");
      }

      const userRole = await transaction.userRole.create({
        data: {
          id: randomUUID(),
          userId: session.user.id,
          roleId: ownerRole.id,
          roleScope: "TENANT",
          organizationId: createdOrganization.id,
          assignedByUserId: session.user.id,
        },
      });

      await transaction.auditLog.create({
        data: {
          organizationId: createdOrganization.id,
          userId: session.user.id,
          targetUserId: session.user.id,
          action: "organization.onboarding.initial_owner",
          result: "SUCCESS",
          details: {
            initialRole: OrganizationRole.OW,
            transactionOutcome: "COMMITTED",
            organizationMembershipId: membership.id,
            membershipRole: OrganizationRole.OW,
            userRoleId: userRole.id,
          },
        },
      });

      return createdOrganization;
    });

    if (!organization) {
      return NextResponse.json(
        { message: "This account has already completed organization onboarding." },
        { status: 409 },
      );
    }

    return NextResponse.json(
      {
        organization: {
          id: organization.id,
          name: organization.name,
          slug: organization.slug,
        },
        role: OrganizationRole.OW,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") {
        const target = error.meta?.target;
        const fields = Array.isArray(target) ? target : [target];

        if (fields.includes("slug")) {
          return NextResponse.json(
            { message: "An organization with this slug already exists." },
            { status: 409 },
          );
        }

        if (fields.includes("userId") || fields.includes("ownerId")) {
          return NextResponse.json(
            { message: "This account has already completed organization onboarding." },
            { status: 409 },
          );
        }
      }

      console.error("Organization onboarding database request failed.", {
        code: error.code,
      });
    } else {
      console.error("Organization onboarding failed.", error);
    }

    return NextResponse.json(
      { message: "Unable to create organization. Please try again." },
      { status: 500 },
    );
  }
}
