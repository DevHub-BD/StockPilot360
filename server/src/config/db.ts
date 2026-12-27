{}
import { Pool } from "pg";

let pool: Pool | undefined;

export function getPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required by the StockPilot API.");
  }

  if (!pool) {
    pool = new Pool({ connectionString });
  }

  return pool;
}