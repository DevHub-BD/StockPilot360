import "dotenv/config";
import { auth } from "../src/lib/auth";
import { prisma } from "../src/lib/prisma";

const demoPassword = "StockPilot360-Demo-Only!";

const organizations = [
  {
    key: "primary",
    id: "demo-stockpilot-primary",
    name: "StockPilot Demo Company",
    slug: "stockpilot-demo",
    type: "RETAIL",
    email: "owner@stockpilot360.com",
    phone: "+8801000000000",
    ownerEmail: "owner@stockpilot360.com",
  },
  {
    key: "secondary",
    id: "demo-stockpilot-secondary",
    name: "StockPilot Demo Company Two",
    slug: "stockpilot-demo-two",
    type: "WHOLESALE",
    email: "owner2@stockpilot360.com",
    phone: "+8801000000001",
    ownerEmail: "owner2@stockpilot360.com",
  },
] as const;

const demoUsers = [
  { email: "superadmin@stockpilot360.com", name: "Demo Super Admin", role: "SUPER_ADMIN", organization: null },
  { email: "owner@stockpilot360.com", name: "Demo Owner", role: "OWNER", organization: "primary" },
  { email: "admin@stockpilot360.com", name: "Demo Org Admin", role: "ORG_ADMIN", organization: "primary" },
  { email: "inventory@stockpilot360.com", name: "Demo Inventory Manager", role: "INVENTORY_MANAGER", organization: "primary" },
  { email: "warehouse@stockpilot360.com", name: "Demo Warehouse Manager", role: "WAREHOUSE_MANAGER", organization: "primary" },
  { email: "procurement@stockpilot360.com", name: "Demo Procurement Officer", role: "PROCUREMENT_OFFICER", organization: "primary" },
  { email: "sales@stockpilot360.com", name: "Demo Sales Manager", role: "SALES_MANAGER", organization: "primary" },
  { email: "finance@stockpilot360.com", name: "Demo Finance Officer", role: "FINANCE_OFFICER", organization: "primary" },
  { email: "viewer@stockpilot360.com", name: "Demo Viewer", role: "VIEWER", organization: "primary" },
  { email: "owner2@stockpilot360.com", name: "Demo Company Two Owner", role: "OWNER", organization: "secondary" },
] as const;

async function seed() {
  if (process.env.SEED_DEMO_USERS !== "true") {
    throw new Error("Set SEED_DEMO_USERS=true to create demo-only accounts.");
  }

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
    const { key, ownerEmail: _ownerEmail, ...data } = organization;
    const savedOrganization = await prisma.organization.upsert({
      where: { slug: organization.slug },
      create: { ...data, ownerId },
      update: {
        name: organization.name,
        type: organization.type,
        email: organization.email,
        phone: organization.phone,
        ownerId,
      },
      select: { id: true },
    });
    organizationIds.set(key, savedOrganization.id);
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
        organizationId,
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
