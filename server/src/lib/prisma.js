"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPrismaClient = getPrismaClient;
const adapter_neon_1 = require("@prisma/adapter-neon");
const client_1 = require("../../../client/src/generated/prisma/client");
const globalForPrisma = globalThis;
function getPrismaClient() {
    if (globalForPrisma.stockPilotPrisma) {
        return globalForPrisma.stockPilotPrisma;
    }
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
        throw new Error("DATABASE_URL is missing");
    }
    const client = new client_1.PrismaClient({
        adapter: new adapter_neon_1.PrismaNeon({ connectionString }),
    });
    globalForPrisma.stockPilotPrisma = client;
    return client;
}
//# sourceMappingURL=prisma.js.map