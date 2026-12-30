import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { getPool } from "../config/db";

const organizationTypes = new Set([
  "RETAIL",
  "WHOLESALE",
  "DISTRIBUTION",
  "MANUFACTURING",
  "OTHER",
]);

export async function createOrganization(request: Request, response: Response) {
  const userId = request.auth?.userId;
  const { name, slug, type, email, phone } = request.body ?? {};

  if (
    !userId ||
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.trim().length > 100 ||
    typeof slug !== "string" ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
    slug.length < 3 ||
    slug.length > 50 ||
    typeof type !== "string" ||
    !organizationTypes.has(type) ||
    typeof email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof phone !== "string" ||
    phone.trim().length < 7 ||
    phone.trim().length > 20 ||
    "organizationId" in request.body
  ) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Enter valid organization details.",
    });
    return;
  }

  const pool = getPool();
  const connection = await pool.connect();
  const organizationId = randomUUID();

  try {
    await connection.query("BEGIN");
    const user = await connection.query<{
      organizationId: string | null;
      role: string;
    }>(
      `SELECT "organizationId", role FROM "user" WHERE id = $1 FOR UPDATE`,
      [userId],
    );
    if (!user.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(401).json({
        code: "UNAUTHORIZED",
        message: "Please sign in again.",
      });
      return;
    }
    if (user.rows[0].organizationId) {
      await connection.query("ROLLBACK");
      response.status(409).json({
        code: "ORGANIZATION_EXISTS",
        message: "Your account already belongs to an organization.",
      });
      return;
    }
    if (user.rows[0].role === "SUPER_ADMIN") {
      await connection.query("ROLLBACK");
      response.status(403).json({
        code: "PERMISSION_DENIED",
        message: "A platform administrator cannot create a tenant organization.",
      });
      return;
    }

    await connection.query(
      `INSERT INTO organization
         (id, name, slug, type, email, phone, "ownerId", status, plan, "trialEndsAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'ACTIVE', 'TRIAL', NOW() + INTERVAL '14 days', NOW())`,
      [
        organizationId,
        name.trim(),
        slug,
        type,
        email.trim().toLowerCase(),
        phone.trim(),
        userId,
      ],
    );
    await connection.query(
      `UPDATE "user"
       SET role = 'OWNER', "organizationId" = $1, "updatedAt" = NOW()
       WHERE id = $2`,
      [organizationId, userId],
    );
    await connection.query(
      `INSERT INTO audit_log
         (id, "organizationId", "userId", action, result, details)
       VALUES ($1, $2, $3, 'organization:create', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        organizationId,
        userId,
        JSON.stringify({ name: name.trim(), slug, type }),
      ],
    );
    await connection.query("COMMIT");
    response.status(201).json({
      id: organizationId,
      name: name.trim(),
      slug,
      type,
      plan: "TRIAL",
    });
  } catch (error) {
    await connection.query("ROLLBACK");
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      response.status(409).json({
        code: "SLUG_EXISTS",
        message: "That organization slug is already in use.",
      });
      return;
    }
    throw error;
  } finally {
    connection.release();
  }
}
