import { config } from "dotenv";

// Next.js keeps local secrets in .env.local; load it before .env fallback.
config({ path: ".env.local" });
config({ path: ".env" });

const organizations = [
  {
    key: "primary",
    id: "demo-demotraders",
    name: "Demo Traders Ltd",
    slug: "demo-traders",
    type: "WHOLESALE",
    email: "owner@demotraders.demo",
    phone: "+8801000000000",
    ownerEmail: "owner@demotraders.demo",
  },
  {
    key: "secondary",
    id: "demo-demotraders-two",
    name: "Demo Traders Two",
    slug: "demo-traders-two",
    type: "RETAIL",
    email: "owner2@demotraders.demo",
    phone: "+8801000000001",
    ownerEmail: "owner2@demotraders.demo",
  },
] as const;

const demoUsers = [
  { email: "sa@stockpilot360.demo", name: "Demo Super Admin", role: "SUPER_ADMIN", organization: null },
  { email: "owner@demotraders.demo", name: "Demo Owner", role: "OWNER", organization: "primary" },
  { email: "admin@demotraders.demo", name: "Demo Org Admin", role: "ORG_ADMIN", organization: "primary" },
  { email: "inventory@demotraders.demo", name: "Demo Inventory Manager", role: "INVENTORY_MANAGER", organization: "primary" },
  { email: "warehouse@demotraders.demo", name: "Demo Warehouse Manager", role: "WAREHOUSE_MANAGER", organization: "primary" },
  { email: "procurement@demotraders.demo", name: "Demo Procurement Officer", role: "PROCUREMENT_OFFICER", organization: "primary" },
  { email: "sales@demotraders.demo", name: "Demo Sales Manager", role: "SALES_MANAGER", organization: "primary" },
  { email: "finance@demotraders.demo", name: "Demo Finance Officer", role: "FINANCE_OFFICER", organization: "primary" },
  { email: "viewer@demotraders.demo", name: "Demo Viewer", role: "VIEWER", organization: "primary" },
  // Extra company + owner so cross-company isolation can be tested.
  { email: "owner2@demotraders.demo", name: "Demo Company Two Owner", role: "OWNER", organization: "secondary" },
] as const;

async function seed() {
  if (process.env.SEED_DEMO_USERS !== "true") {
    throw new Error("Set SEED_DEMO_USERS=true to create demo-only accounts.");
  }

  const demoPassword = process.env.SEED_DEMO_PASSWORD;
  if (!demoPassword || demoPassword.length < 8) {
    throw new Error(
      "Set SEED_DEMO_PASSWORD (at least 8 characters) before seeding demo accounts. Demo passwords must come from an environment variable.",
    );
  }

  // Import after loading .env.local/.env so DATABASE_URL is available.
  const { auth } = await import("../src/lib/auth");
  const { prisma } = await import("../src/lib/prisma");

  try {
    const userIds = new Map<string, string>();
    for (const demoUser of demoUsers) {
      const existing = await prisma.user.findUnique({
        where: { email: demoUser.email },
        select: { id: true },
      });

      if (!existing) {
        await auth.api.signUpEmail({
          body: {
            email: demoUser.email,
            password: demoPassword,
            name: demoUser.name,
          },
        });
      }

      const user = await prisma.user.findUnique({
        where: { email: demoUser.email },
        select: { id: true },
      });
      if (!user) {
        throw new Error(`Better Auth did not create ${demoUser.email}.`);
      }

      userIds.set(demoUser.email, user.id);
    }

    const organizationIds = new Map<string, string>();
    for (const organization of organizations) {
      const ownerId = userIds.get(organization.ownerEmail);
      if (!ownerId) throw new Error(`Missing demo owner ${organization.ownerEmail}.`);
      const savedOrganization = await prisma.organization.upsert({
        where: { slug: organization.slug },
        create: {
          id: organization.id,
          name: organization.name,
          slug: organization.slug,
          type: organization.type,
          email: organization.email,
          phone: organization.phone,
          ownerId,
          status: "ACTIVE",
          plan: "TRIAL",
          trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
        update: {
          name: organization.name,
          type: organization.type,
          email: organization.email,
          phone: organization.phone,
          ownerId,
        },
        select: { id: true },
      });
      organizationIds.set(organization.key, savedOrganization.id);
    }

    for (const demoUser of demoUsers) {
      const userId = userIds.get(demoUser.email);
      if (!userId) throw new Error(`Missing demo account ${demoUser.email}.`);
      const organizationId = demoUser.organization
        ? organizationIds.get(demoUser.organization)
        : null;
      if (demoUser.organization && !organizationId) {
        throw new Error(`Missing demo organization ${demoUser.organization}.`);
      }

      await prisma.user.update({
        where: { id: userId },
        data: {
          name: demoUser.name,
          role: demoUser.role,
          status: "ACTIVE",
          organizationId,
        },
      });
    }

    console.log(
      `Seeded ${demoUsers.length} demo accounts and ${organizations.length} organizations.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

seed().catch((error: unknown) => {
  console.error("Demo account seeding failed:", error);
  process.exitCode = 1;
});
