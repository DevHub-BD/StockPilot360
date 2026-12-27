import { randomUUID } from "node:crypto";
import { getPool } from "../src/config/db";

async function promoteSuperAdmin() {
  const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) {
    throw new Error("Set SUPER_ADMIN_EMAIL to an existing account email.");
  }

  const pool = getPool();
  const connection = await pool.connect();
  try {
    await connection.query("BEGIN");
    const user = await connection.query<{
      id: string;
      role: string;
      organizationId: string | null;
      status: string;
    }>(
      `SELECT id, role, "organizationId", status
       FROM "user" WHERE lower(email) = $1 FOR UPDATE`,
      [email],
    );
    const existingUser = user.rows[0];
    if (!existingUser) {
      throw new Error("No account exists for SUPER_ADMIN_EMAIL.");
    }
    if (existingUser.organizationId) {
      throw new Error(
        "The account belongs to an organization; use a separate platform admin account.",
      );
    }
    if (existingUser.status !== "ACTIVE") {
      throw new Error("The account must be active before promotion.");
    }

    await connection.query(
      `UPDATE "user" SET role = 'SUPER_ADMIN', "updatedAt" = NOW()
       WHERE id = $1`,
      [existingUser.id],
    );
    await connection.query(
      `INSERT INTO audit_log
         (id, "organizationId", "userId", action, result, details)
       VALUES ($1, NULL, $2, 'user:promote_super_admin', 'ALLOWED', $3::jsonb)`,
      [
        randomUUID(),
        existingUser.id,
        JSON.stringify({ previousRole: existingUser.role }),
      ],
    );
    await connection.query("COMMIT");
    console.log(`Promoted ${email} to SUPER_ADMIN.`);
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
    await pool.end();
  }
}

promoteSuperAdmin().catch((error: unknown) => {
  console.error("Super Admin promotion failed:", error);
  process.exitCode = 1;
});
