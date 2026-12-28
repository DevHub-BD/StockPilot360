import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { getPool } from "../config/db";

function isPgError(error: unknown, code: string) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === code
  );
}

// =============================================================================
// Warehouses (Godowns)
// =============================================================================

export async function listWarehouses(request: Request, response: Response) {
  const organizationId = request.auth?.organizationId;
  if (!organizationId) {
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "A tenant user is required.",
    });
    return;
  }

  const result = await getPool().query(
    `SELECT w.id, w.name, w.code, w.address, w.status,
            (SELECT COUNT(*)::int FROM bin b
             WHERE b."organizationId" = $1 AND b."warehouseId" = w.id) AS "binCount",
            COALESCE(SUM(sb."availableQty"), 0)::int AS "availableQty",
            COALESCE(SUM(sb."reservedQty"), 0)::int AS "reservedQty",
            COALESCE(SUM(sb."inTransitQty"), 0)::int AS "inTransitQty",
            w."createdAt", w."updatedAt"
     FROM warehouse w
     LEFT JOIN stock_balance sb ON sb."warehouseId" = w.id AND sb."organizationId" = $1
     WHERE w."organizationId" = $1
     GROUP BY w.id
     ORDER BY w."createdAt" ASC, w.name ASC`,
    [organizationId],
  );

  response.json({ warehouses: result.rows });
}

export async function createWarehouse(request: Request, response: Response) {
  const actor = request.auth;
  const name = typeof request.body?.name === "string" ? request.body.name.trim() : "";
  const code =
    typeof request.body?.code === "string" && request.body.code.trim()
      ? request.body.code.trim().toUpperCase()
      : null;
  const address = typeof request.body?.address === "string" ? request.body.address.trim() : "";
  const status = request.body?.status === "INACTIVE" ? "INACTIVE" : "ACTIVE";

  if (!actor?.organizationId || name.length < 2 || name.length > 100) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Warehouse name must be between 2 and 100 characters.",
    });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");
    const id = randomUUID();
    const result = await connection.query(
      `INSERT INTO warehouse (id, "organizationId", name, code, address, status, "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       RETURNING id, name, code, address, status, "createdAt", "updatedAt"`,
      [id, actor.organizationId, name, code, address, status],
    );

    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'warehouse:create', 'warehouse:manage', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ warehouseId: id, name, code }),
      ],
    );

    await connection.query("COMMIT");
    response.status(201).json({ warehouse: result.rows[0] });
  } catch (error) {
    await connection.query("ROLLBACK");
    if (isPgError(error, "23505")) {
      response.status(409).json({
        code: "WAREHOUSE_EXISTS",
        message: "A warehouse with this name already exists.",
      });
      return;
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function updateWarehouse(request: Request, response: Response) {
  const actor = request.auth;
  const warehouseId = request.params.warehouseId;
  const name = typeof request.body?.name === "string" ? request.body.name.trim() : "";
  const code =
    typeof request.body?.code === "string" && request.body.code.trim()
      ? request.body.code.trim().toUpperCase()
      : null;
  const address = typeof request.body?.address === "string" ? request.body.address.trim() : "";
  const status = request.body?.status === "INACTIVE" ? "INACTIVE" : "ACTIVE";

  if (
    !actor?.organizationId ||
    typeof warehouseId !== "string" ||
    name.length < 2 ||
    name.length > 100
  ) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Provide a valid warehouse and name (2–100 characters).",
    });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");
    const result = await connection.query(
      `UPDATE warehouse
       SET name = $1, code = $2, address = $3, status = $4, "updatedAt" = NOW()
       WHERE id = $5 AND "organizationId" = $6
       RETURNING id, name, code, address, status, "createdAt", "updatedAt"`,
      [name, code, address, status, warehouseId, actor.organizationId],
    );

    if (!result.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({
        code: "WAREHOUSE_NOT_FOUND",
        message: "Warehouse not found.",
      });
      return;
    }

    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'warehouse:update', 'warehouse:manage', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ warehouseId, name, code, status }),
      ],
    );

    await connection.query("COMMIT");
    response.json({ warehouse: result.rows[0] });
  } catch (error) {
    await connection.query("ROLLBACK");
    if (isPgError(error, "23505")) {
      response.status(409).json({
        code: "WAREHOUSE_EXISTS",
        message: "A warehouse with this name already exists.",
      });
      return;
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function deleteWarehouse(request: Request, response: Response) {
  const actor = request.auth;
  const warehouseId = request.params.warehouseId;
  if (!actor?.organizationId || typeof warehouseId !== "string") {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "A valid warehouse ID is required.",
    });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");
    const deleted = await connection.query<{ name: string }>(
      `DELETE FROM warehouse
       WHERE id = $1 AND "organizationId" = $2
       RETURNING name`,
      [warehouseId, actor.organizationId],
    );

    if (!deleted.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({
        code: "WAREHOUSE_NOT_FOUND",
        message: "Warehouse not found.",
      });
      return;
    }

    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'warehouse:delete', 'warehouse:manage', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ warehouseId, name: deleted.rows[0].name }),
      ],
    );

    await connection.query("COMMIT");
    response.status(204).end();
  } catch (error) {
    await connection.query("ROLLBACK");
    if (isPgError(error, "23503")) {
      response.status(409).json({
        code: "WAREHOUSE_IN_USE",
        message: "This warehouse has related records and cannot be deleted. Mark it Inactive instead.",
      });
      return;
    }
    throw error;
  } finally {
    connection.release();
  }
}

// =============================================================================
// Bins
// =============================================================================

export async function listBins(request: Request, response: Response) {
  const organizationId = request.auth?.organizationId;
  const warehouseId = request.params.warehouseId;
  if (!organizationId || typeof warehouseId !== "string") {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "A valid warehouse ID is required.",
    });
    return;
  }

  const result = await getPool().query(
    `SELECT id, "warehouseId", code, description, "createdAt", "updatedAt"
     FROM bin
     WHERE "organizationId" = $1 AND "warehouseId" = $2
     ORDER BY code ASC`,
    [organizationId, warehouseId],
  );

  response.json({ bins: result.rows });
}

export async function createBin(request: Request, response: Response) {
  const actor = request.auth;
  const warehouseId = request.params.warehouseId;
  const code = typeof request.body?.code === "string" ? request.body.code.trim().toUpperCase() : "";
  const description =
    typeof request.body?.description === "string" && request.body.description.trim()
      ? request.body.description.trim()
      : null;

  if (
    !actor?.organizationId ||
    typeof warehouseId !== "string" ||
    code.length < 1 ||
    code.length > 40
  ) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Provide a valid warehouse and bin code (1–40 characters).",
    });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");
    const wh = await connection.query<{ id: string }>(
      `SELECT id FROM warehouse WHERE id = $1 AND "organizationId" = $2`,
      [warehouseId, actor.organizationId],
    );
    if (!wh.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({
        code: "WAREHOUSE_NOT_FOUND",
        message: "Warehouse not found.",
      });
      return;
    }

    const id = randomUUID();
    const result = await connection.query(
      `INSERT INTO bin (id, "organizationId", "warehouseId", code, description, "updatedAt")
       VALUES ($1, $2, $3, $4, $5, NOW())
       RETURNING id, "warehouseId", code, description, "createdAt", "updatedAt"`,
      [id, actor.organizationId, warehouseId, code, description],
    );

    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'bin:create', 'warehouse:manage', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ binId: id, warehouseId, code }),
      ],
    );

    await connection.query("COMMIT");
    response.status(201).json({ bin: result.rows[0] });
  } catch (error) {
    await connection.query("ROLLBACK");
    if (isPgError(error, "23505")) {
      response.status(409).json({
        code: "BIN_EXISTS",
        message: "A bin with this code already exists in this warehouse.",
      });
      return;
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function deleteBin(request: Request, response: Response) {
  const actor = request.auth;
  const binId = request.params.binId;
  if (!actor?.organizationId || typeof binId !== "string") {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "A valid bin ID is required.",
    });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");
    const deleted = await connection.query<{ code: string; warehouseId: string }>(
      `DELETE FROM bin WHERE id = $1 AND "organizationId" = $2 RETURNING code, "warehouseId"`,
      [binId, actor.organizationId],
    );
    if (!deleted.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({
        code: "BIN_NOT_FOUND",
        message: "Bin not found.",
      });
      return;
    }

    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'bin:delete', 'warehouse:manage', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ binId, ...deleted.rows[0] }),
      ],
    );

    await connection.query("COMMIT");
    response.status(204).end();
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

// =============================================================================
// Stock Balances & Stock Ledger Views
// =============================================================================

export async function listStockBalances(request: Request, response: Response) {
  const organizationId = request.auth?.organizationId;
  if (!organizationId) {
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "A tenant user is required.",
    });
    return;
  }

  const warehouseId = typeof request.query.warehouseId === "string" ? request.query.warehouseId.trim() : "";
  const productId = typeof request.query.productId === "string" ? request.query.productId.trim() : "";
  const search = typeof request.query.search === "string" ? request.query.search.trim() : "";

  const params: unknown[] = [organizationId];
  const conditions: string[] = [`sb."organizationId" = $1`];

  if (warehouseId) {
    params.push(warehouseId);
    conditions.push(`sb."warehouseId" = $${params.length}`);
  }
  if (productId) {
    params.push(productId);
    conditions.push(`sb."productId" = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length} OR COALESCE(b."batchNo", '') ILIKE $${params.length})`);
  }

  const result = await getPool().query(
    `SELECT sb.id, sb."productId", p.name AS "productName", p.sku, p.unit,
            sb."warehouseId", w.name AS "warehouseName",
            sb."batchId", b."batchNo", b."expiryDate", b.status AS "batchStatus",
            sb."availableQty", sb."reservedQty", sb."damagedQty",
            sb."blockedQty", sb."inTransitQty", sb."expiredQty", sb."updatedAt"
     FROM stock_balance sb
     JOIN product p ON p.id = sb."productId" AND p."organizationId" = $1
     JOIN warehouse w ON w.id = sb."warehouseId" AND w."organizationId" = $1
     LEFT JOIN stock_batch b ON b.id = sb."batchId" AND b."organizationId" = $1
     WHERE ${conditions.join(" AND ")}
     ORDER BY w.name ASC, p.name ASC, b."expiryDate" ASC NULLS LAST`,
    params,
  );

  response.json({ balances: result.rows });
}

export async function listStockLedger(request: Request, response: Response) {
  const organizationId = request.auth?.organizationId;
  if (!organizationId) {
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "A tenant user is required.",
    });
    return;
  }

  const warehouseId = typeof request.query.warehouseId === "string" ? request.query.warehouseId.trim() : "";
  const productId = typeof request.query.productId === "string" ? request.query.productId.trim() : "";
  const limit = Math.min(200, Math.max(1, Number.parseInt(String(request.query.limit ?? "100"), 10) || 100));

  const params: unknown[] = [organizationId];
  const conditions: string[] = [`sl."organizationId" = $1`];

  if (warehouseId) {
    params.push(warehouseId);
    conditions.push(`sl."warehouseId" = $${params.length}`);
  }
  if (productId) {
    params.push(productId);
    conditions.push(`sl."productId" = $${params.length}`);
  }

  params.push(limit);
  const result = await getPool().query(
    `SELECT sl.id, sl."productId", p.name AS "productName", p.sku,
            sl."warehouseId", w.name AS "warehouseName",
            sl."batchId", b."batchNo",
            sl."movementType", sl.qty, sl."unitCost"::float8 AS "unitCost",
            sl."refType", sl."refId", sl.reason,
            u.name AS "actorName", sl."createdAt"
     FROM stock_ledger sl
     JOIN product p ON p.id = sl."productId" AND p."organizationId" = $1
     JOIN warehouse w ON w.id = sl."warehouseId" AND w."organizationId" = $1
     LEFT JOIN stock_batch b ON b.id = sl."batchId" AND b."organizationId" = $1
     JOIN "user" u ON u.id = sl."userId"
     WHERE ${conditions.join(" AND ")}
     ORDER BY sl."createdAt" DESC
     LIMIT $${params.length}`,
    params,
  );

  response.json({ entries: result.rows });
}
