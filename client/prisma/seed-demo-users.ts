import "dotenv/config";
import { auth } from "../src/lib/auth";
import { prisma } from "../src/lib/prisma";

const demoPassword = "StockPilot360-Demo-Only!";

const organizations = [
  {
    id: "demo-stockpilot-primary",
    name: "StockPilot Demo Company",
    slug: "stockpilot-demo",
    type: "RETAIL",
    email: "owner@stockpilot360.com",
    phone: "+8801000000000",
  },
  {
    id: "demo-stockpilot-secondary",
    name: "StockPilot Demo Company Two",
    slug: "stockpilot-demo-two",
    type: "WHOLESALE",
    email: "owner2@stockpilot360.com",
    phone: "+8801000000001",
  },
] as const;

const demoUsers = [
  { email: "superadmin@stockpilot360.com", name: "Demo Super Admin", role: "SUPER_ADMIN", organization: null },
  { email: "owner@stockpilot360.com", name: "Demo Owner", role: "OWNER", organization: organizations[0].id },
  { email: "admin@stockpilot360.com", name: "Demo Org Admin", role: "ORG_ADMIN", organization: organizations[0].id },
  { email: "inventory@stockpilot360.com", name: "Demo Inventory Manager", role: "INVENTORY_MANAGER", organization: organizations[0].id },
  { email: "warehouse@stockpilot360.com", name: "Demo Warehouse Manager", role: "WAREHOUSE_MANAGER", organization: organizations[0].id },
  { email: "procurement@stockpilot360.com", name: "Demo Procurement Officer", role: "PROCUREMENT_OFFICER", organization: organizations[0].id },
  { email: "sales@stockpilot360.com", name: "Demo Sales Manager", role: "SALES_MANAGER", organization: organizations[0].id },
  { email: "finance@stockpilot360.com", name: "Demo Finance Officer", role: "FINANCE_OFFICER", organization: organizations[0].id },
  { email: "viewer@stockpilot360.com", name: "Demo Viewer", role: "VIEWER", organization: organizations[0].id },
  { email: "owner2@stockpilot360.com", name: "Demo Company Two Owner", role: "OWNER", organization: organizations[1].id },
] as const;

async function seed() {
  if (process.env.SEED_DEMO_USERS !== "true") {
    throw new Error("Set SEED_DEMO_USERS=true to create demo-only accounts.");
  }

  for (const organization of organizations) {
    await prisma.organization.upsert({
      where: { slug: organization.slug },
      create: organization,
      update: {
        name: organization.name,
        type: organization.type,
        email: organization.email,
        phone: organization.phone,
      },
    });
  }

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

    await prisma.user.update({
      where: { id: user.id },
      data: {
        name: demoUser.name,
        role: demoUser.role,
        organizationId: demoUser.organization,
      },
    });
  }

  console.log(`Seeded ${demoUsers.length} demo accounts and two organizations.`);
}

seed()
  .catch((error: unknown) => {
    console.error("Demo account seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
