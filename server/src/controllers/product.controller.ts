import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { getPool } from "../config/db";

function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isPgError(error: unknown, code: string) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === code
  );
}

// =============================================================================
// Categories
// =============================================================================

export async function listCategories(request: Request, response: Response) {
  const organizationId = request.auth?.organizationId;
  if (!organizationId) {
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "A tenant user is required.",
    });
    return;
  }

  const result = await getPool().query(
    `SELECT c.id, c.name, c."parentId", p.name AS "parentName",
            (SELECT COUNT(*)::int FROM product pr
             WHERE pr."organizationId" = $1 AND pr."categoryId" = c.id) AS "productCount",
            c."createdAt", c."updatedAt"
     FROM category c
     LEFT JOIN category p ON p.id = c."parentId" AND p."organizationId" = $1
     WHERE c."organizationId" = $1
     ORDER BY c.name ASC`,
    [organizationId],
  );

  response.json({ categories: result.rows });
}

export async function createCategory(request: Request, response: Response) {
  const actor = request.auth;
  const name = typeof request.body?.name === "string" ? request.body.name.trim() : "";
  const parentId =
    typeof request.body?.parentId === "string" && request.body.parentId.trim()
      ? request.body.parentId.trim()
      : null;

  if (!actor?.organizationId || name.length < 2 || name.length > 80) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Category name must be between 2 and 80 characters.",
    });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");

    if (parentId) {
      const parent = await connection.query<{ id: string }>(
        `SELECT id FROM category WHERE id = $1 AND "organizationId" = $2`,
        [parentId, actor.organizationId],
      );
      if (!parent.rows[0]) {
        await connection.query("ROLLBACK");
        response.status(404).json({
          code: "CATEGORY_NOT_FOUND",
          message: "Selected parent category does not exist.",
        });
        return;
      }
    }

    const id = randomUUID();
    const result = await connection.query(
      `INSERT INTO category (id, "organizationId", name, "parentId", "updatedAt")
       VALUES ($1, $2, $3, $4, NOW())
       RETURNING id, name, "parentId", "createdAt", "updatedAt"`,
      [id, actor.organizationId, name, parentId],
    );

    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'category:create', 'product:create', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ categoryId: id, name, parentId }),
      ],
    );

    await connection.query("COMMIT");
    response.status(201).json({ category: result.rows[0] });
  } catch (error) {
    await connection.query("ROLLBACK");
    if (isPgError(error, "23505")) {
      response.status(409).json({
        code: "CATEGORY_EXISTS",
        message: "A category with this name already exists.",
      });
      return;
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function updateCategory(request: Request, response: Response) {
  const actor = request.auth;
  const categoryId = request.params.categoryId;
  const name = typeof request.body?.name === "string" ? request.body.name.trim() : "";
  const parentId =
    typeof request.body?.parentId === "string" && request.body.parentId.trim()
      ? request.body.parentId.trim()
      : null;

  if (
    !actor?.organizationId ||
    typeof categoryId !== "string" ||
    name.length < 2 ||
    name.length > 80
  ) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Provide a valid category and name (2–80 characters).",
    });
    return;
  }

  if (parentId === categoryId) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "A category cannot be its own parent.",
    });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");

    if (parentId) {
      const parent = await connection.query<{ id: string }>(
        `SELECT id FROM category WHERE id = $1 AND "organizationId" = $2`,
        [parentId, actor.organizationId],
      );
      if (!parent.rows[0]) {
        await connection.query("ROLLBACK");
        response.status(404).json({
          code: "CATEGORY_NOT_FOUND",
          message: "Selected parent category does not exist.",
        });
        return;
      }
    }

    const result = await connection.query(
      `UPDATE category
       SET name = $1, "parentId" = $2, "updatedAt" = NOW()
       WHERE id = $3 AND "organizationId" = $4
       RETURNING id, name, "parentId", "createdAt", "updatedAt"`,
      [name, parentId, categoryId, actor.organizationId],
    );

    if (!result.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({
        code: "CATEGORY_NOT_FOUND",
        message: "Category not found.",
      });
      return;
    }

    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'category:update', 'product:update', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ categoryId, name, parentId }),
      ],
    );

    await connection.query("COMMIT");
    response.json({ category: result.rows[0] });
  } catch (error) {
    await connection.query("ROLLBACK");
    if (isPgError(error, "23505")) {
      response.status(409).json({
        code: "CATEGORY_EXISTS",
        message: "A category with this name already exists.",
      });
      return;
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function deleteCategory(request: Request, response: Response) {
  const actor = request.auth;
  const categoryId = request.params.categoryId;
  if (!actor?.organizationId || typeof categoryId !== "string") {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "A valid category is required.",
    });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");
    const existing = await connection.query<{ name: string }>(
      `DELETE FROM category
       WHERE id = $1 AND "organizationId" = $2
       RETURNING name`,
      [categoryId, actor.organizationId],
    );

    if (!existing.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({
        code: "CATEGORY_NOT_FOUND",
        message: "Category not found.",
      });
      return;
    }

    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'category:delete', 'product:delete', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ categoryId, name: existing.rows[0].name }),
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
// Products
// =============================================================================

interface ValidProductInput {
  name: string;
  sku: string;
  barcode: string | null;
  categoryId: string | null;
  description: string | null;
  unit: string;
  buyPrice: number;
  salePrice: number;
  minStock: number;
  maxStock: number;
  status: "ACTIVE" | "INACTIVE";
}

function parseProductInput(body: Record<string, unknown> | undefined): ValidProductInput | string {
  if (!body) return "Request body is required.";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const sku = typeof body.sku === "string" ? body.sku.trim().toUpperCase() : "";
  const barcode =
    typeof body.barcode === "string" && body.barcode.trim()
      ? body.barcode.trim()
      : null;
  const categoryId =
    typeof body.categoryId === "string" && body.categoryId.trim()
      ? body.categoryId.trim()
      : null;
  const description =
    typeof body.description === "string" && body.description.trim()
      ? body.description.trim()
      : null;
  const unit =
    typeof body.unit === "string" && body.unit.trim()
      ? body.unit.trim()
      : "pcs";
  const buyPrice = Number(body.buyPrice ?? 0);
  const salePrice = Number(body.salePrice ?? 0);
  const minStock = Number(body.minStock ?? 0);
  const maxStock = Number(body.maxStock ?? 0);
  const status = body.status === "INACTIVE" ? "INACTIVE" : "ACTIVE";

  if (name.length < 2 || name.length > 120) {
    return "Product name must be between 2 and 120 characters.";
  }
  if (sku.length < 2 || sku.length > 50 || !/^[A-Z0-9._-]+$/.test(sku)) {
    return "SKU must be 2–50 chars (letters, numbers, hyphens, dots, or underscores).";
  }
  if (!Number.isFinite(buyPrice) || buyPrice < 0) {
    return "Buy price must be a non-negative number.";
  }
  if (!Number.isFinite(salePrice) || salePrice < 0) {
    return "Sale price must be a non-negative number.";
  }
  if (!Number.isInteger(minStock) || minStock < 0) {
    return "Minimum stock must be a non-negative integer.";
  }
  if (!Number.isInteger(maxStock) || maxStock < 0) {
    return "Maximum stock must be a non-negative integer.";
  }
  if (maxStock > 0 && maxStock < minStock) {
    return "Maximum stock must be greater than or equal to minimum stock.";
  }
  if (unit.length > 20) {
    return "Unit must be 20 characters or fewer.";
  }

  return {
    name,
    sku,
    barcode,
    categoryId,
    description,
    unit,
    buyPrice: round2(buyPrice),
    salePrice: round2(salePrice),
    minStock,
    maxStock,
    status,
  };
}

export async function listProducts(request: Request, response: Response) {
  const organizationId = request.auth?.organizationId;
  if (!organizationId) {
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "A tenant user is required.",
    });
    return;
  }

  const search = typeof request.query.search === "string" ? request.query.search.trim() : "";
  const categoryId = typeof request.query.categoryId === "string" ? request.query.categoryId.trim() : "";
  const status = typeof request.query.status === "string" ? request.query.status.trim() : "";
  const page = Math.max(1, Number.parseInt(String(request.query.page ?? "1"), 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(String(request.query.pageSize ?? "25"), 10) || 25));
  const offset = (page - 1) * pageSize;

  const params: unknown[] = [organizationId];
  const conditions: string[] = [`p."organizationId" = $1`];

  if (search) {
    params.push(`%${search}%`);
    conditions.push(
      `(p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length} OR COALESCE(p.barcode, '') ILIKE $${params.length})`,
    );
  }
  if (categoryId) {
    params.push(categoryId);
    conditions.push(`p."categoryId" = $${params.length}`);
  }
  if (status === "ACTIVE" || status === "INACTIVE") {
    params.push(status);
    conditions.push(`p.status = $${params.length}`);
  }

  const whereClause = conditions.join(" AND ");
  const countResult = await getPool().query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM product p WHERE ${whereClause}`,
    params,
  );
  const total = Number(countResult.rows[0]?.total ?? "0");

  params.push(pageSize, offset);
  const result = await getPool().query(
    `SELECT p.id, p.name, p.sku, p.barcode, p."categoryId",
            c.name AS "categoryName", p.description, p.unit,
            p."buyPrice"::float8 AS "buyPrice",
            p."salePrice"::float8 AS "salePrice",
            p."avgUnitCost"::float8 AS "avgUnitCost",
            p."minStock", p."maxStock", p.status,
            COALESCE(SUM(sb."availableQty"), 0)::int AS "availableQty",
            COALESCE(SUM(sb."reservedQty"), 0)::int AS "reservedQty",
            p."createdAt", p."updatedAt"
     FROM product p
     LEFT JOIN category c ON c.id = p."categoryId" AND c."organizationId" = $1
     LEFT JOIN stock_balance sb ON sb."productId" = p.id AND sb."organizationId" = $1
     WHERE ${whereClause}
     GROUP BY p.id, c.name
     ORDER BY p."createdAt" DESC, p.name ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  response.json({
    products: result.rows,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  });
}

export async function getProduct(request: Request, response: Response) {
  const organizationId = request.auth?.organizationId;
  const productId = request.params.productId;
  if (!organizationId || typeof productId !== "string") {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "A valid product ID is required.",
    });
    return;
  }

  const result = await getPool().query(
    `SELECT p.id, p.name, p.sku, p.barcode, p."categoryId",
            c.name AS "categoryName", p.description, p.unit,
            p."buyPrice"::float8 AS "buyPrice",
            p."salePrice"::float8 AS "salePrice",
            p."avgUnitCost"::float8 AS "avgUnitCost",
            p."minStock", p."maxStock", p.status,
            p."createdAt", p."updatedAt"
     FROM product p
     LEFT JOIN category c ON c.id = p."categoryId" AND c."organizationId" = $1
     WHERE p.id = $2 AND p."organizationId" = $1`,
    [organizationId, productId],
  );

  if (!result.rows[0]) {
    response.status(404).json({
      code: "PRODUCT_NOT_FOUND",
      message: "Product not found.",
    });
    return;
  }

  response.json({ product: result.rows[0] });
}

export async function createProduct(request: Request, response: Response) {
  const actor = request.auth;
  if (!actor?.organizationId) {
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "A tenant user is required.",
    });
    return;
  }

  const parsed = parseProductInput(request.body as Record<string, unknown> | undefined);
  if (typeof parsed === "string") {
    response.status(400).json({ code: "INVALID_INPUT", message: parsed });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");

    if (parsed.categoryId) {
      const cat = await connection.query<{ id: string }>(
        `SELECT id FROM category WHERE id = $1 AND "organizationId" = $2`,
        [parsed.categoryId, actor.organizationId],
      );
      if (!cat.rows[0]) {
        await connection.query("ROLLBACK");
        response.status(404).json({
          code: "CATEGORY_NOT_FOUND",
          message: "Selected category does not exist.",
        });
        return;
      }
    }

    const id = randomUUID();
    const result = await connection.query(
      `INSERT INTO product (
         id, "organizationId", "categoryId", sku, barcode, name, description,
         unit, "buyPrice", "salePrice", "avgUnitCost", "minStock", "maxStock", status, "updatedAt"
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$9,$11,$12,$13,NOW())
       RETURNING id, name, sku, barcode, "categoryId", description, unit,
                 "buyPrice"::float8 AS "buyPrice",
                 "salePrice"::float8 AS "salePrice",
                 "avgUnitCost"::float8 AS "avgUnitCost",
                 "minStock", "maxStock", status, "createdAt", "updatedAt"`,
      [
        id,
        actor.organizationId,
        parsed.categoryId,
        parsed.sku,
        parsed.barcode,
        parsed.name,
        parsed.description,
        parsed.unit,
        parsed.buyPrice,
        parsed.salePrice,
        parsed.minStock,
        parsed.maxStock,
        parsed.status,
      ],
    );

    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'product:create', 'product:create', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ productId: id, sku: parsed.sku, name: parsed.name }),
      ],
    );

    await connection.query("COMMIT");
    response.status(201).json({ product: result.rows[0] });
  } catch (error) {
    await connection.query("ROLLBACK");
    if (isPgError(error, "23505")) {
      response.status(409).json({
        code: "SKU_EXISTS",
        message: "A product with this SKU already exists in your organization.",
      });
      return;
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function updateProduct(request: Request, response: Response) {
  const actor = request.auth;
  const productId = request.params.productId;
  if (!actor?.organizationId || typeof productId !== "string") {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "A valid product ID is required.",
    });
    return;
  }

  const parsed = parseProductInput(request.body as Record<string, unknown> | undefined);
  if (typeof parsed === "string") {
    response.status(400).json({ code: "INVALID_INPUT", message: parsed });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");

    if (parsed.categoryId) {
      const cat = await connection.query<{ id: string }>(
        `SELECT id FROM category WHERE id = $1 AND "organizationId" = $2`,
        [parsed.categoryId, actor.organizationId],
      );
      if (!cat.rows[0]) {
        await connection.query("ROLLBACK");
        response.status(404).json({
          code: "CATEGORY_NOT_FOUND",
          message: "Selected category does not exist.",
        });
        return;
      }
    }

    const result = await connection.query(
      `UPDATE product
       SET "categoryId" = $1, sku = $2, barcode = $3, name = $4, description = $5,
           unit = $6, "buyPrice" = $7, "salePrice" = $8, "minStock" = $9, "maxStock" = $10,
           status = $11, "updatedAt" = NOW()
       WHERE id = $12 AND "organizationId" = $13
       RETURNING id, name, sku, barcode, "categoryId", description, unit,
                 "buyPrice"::float8 AS "buyPrice",
                 "salePrice"::float8 AS "salePrice",
                 "avgUnitCost"::float8 AS "avgUnitCost",
                 "minStock", "maxStock", status, "createdAt", "updatedAt"`,
      [
        parsed.categoryId,
        parsed.sku,
        parsed.barcode,
        parsed.name,
        parsed.description,
        parsed.unit,
        parsed.buyPrice,
        parsed.salePrice,
        parsed.minStock,
        parsed.maxStock,
        parsed.status,
        productId,
        actor.organizationId,
      ],
    );

    if (!result.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({
        code: "PRODUCT_NOT_FOUND",
        message: "Product not found.",
      });
      return;
    }

    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'product:update', 'product:update', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ productId, sku: parsed.sku, name: parsed.name }),
      ],
    );

    await connection.query("COMMIT");
    response.json({ product: result.rows[0] });
  } catch (error) {
    await connection.query("ROLLBACK");
    if (isPgError(error, "23505")) {
      response.status(409).json({
        code: "SKU_EXISTS",
        message: "A product with this SKU already exists in your organization.",
      });
      return;
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function deleteProduct(request: Request, response: Response) {
  const actor = request.auth;
  const productId = request.params.productId;
  if (!actor?.organizationId || typeof productId !== "string") {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "A valid product ID is required.",
    });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");

    const deleted = await connection.query<{ sku: string; name: string }>(
      `DELETE FROM product
       WHERE id = $1 AND "organizationId" = $2
       RETURNING sku, name`,
      [productId, actor.organizationId],
    );

    if (!deleted.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({
        code: "PRODUCT_NOT_FOUND",
        message: "Product not found.",
      });
      return;
    }

    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'product:delete', 'product:delete', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ productId, sku: deleted.rows[0].sku, name: deleted.rows[0].name }),
      ],
    );

    await connection.query("COMMIT");
    response.status(204).end();
  } catch (error) {
    await connection.query("ROLLBACK");
    if (isPgError(error, "23503")) {
      response.status(409).json({
        code: "PRODUCT_IN_USE",
        message: "This product is referenced by orders or transfers and cannot be deleted. Mark it Inactive instead.",
      });
      return;
    }
    throw error;
  } finally {
    connection.release();
  }
}
