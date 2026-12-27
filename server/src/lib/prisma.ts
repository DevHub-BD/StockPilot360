import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../../../client/src/generated/prisma/client";

type PrismaGlobal = typeof globalThis & {
  stockPilotPrisma?: PrismaClient;
};

const globalForPrisma = globalThis as PrismaGlobal;

export function getPrismaClient(): PrismaClient {
  if (globalForPrisma.stockPilotPrisma) {
    return globalForPrisma.stockPilotPrisma;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is missing");
  }

  const client = new PrismaClient({
    adapter: new PrismaNeon({ connectionString }),
  });

  globalForPrisma.stockPilotPrisma = client;
  return client;
}
