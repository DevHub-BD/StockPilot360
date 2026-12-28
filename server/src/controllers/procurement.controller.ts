import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { getPool } from "../config/db";

function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function round4(value: number) {
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

function isPgError(error: unknown, code: string) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === code
  );
}

function generateDocNumber(prefix: string) {
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const suffix = randomUUID().slice(0, 6).toUpperCase();
  return `${prefix}-${stamp}-${suffix}`;
}

// =============================================================================
// Suppliers
// =============================================================================

export async function listSuppliers(request: Request, response: Response) {
  const organizationId = request.auth?.organizationId;
  if (!organizationId) {
    response.status(403).json({ code: "PERMISSION_DENIED", message: "A tenant user is required." });
    return;
  }

  const result = await getPool().query(
    `SELECT s.id, s.name, s.phone, s.email, s.address, s.status,
            COALESCE((SELECT SUM(po."totalAmount") FROM purchase_order po
                      WHERE po."organizationId" = $1 AND po."supplierId" = s.id AND po.status <> 'CANCELLED'), 0)::float8 AS "totalOrdered",
            COALESCE((SELECT SUM(sp.amount) FROM supplier_payment sp
                      WHERE sp."organizationId" = $1 AND sp."supplierId" = s.id), 0)::float8 AS "totalPaid",
            s."createdAt", s."updatedAt"
     FROM supplier s
     WHERE s."organizationId" = $1
     ORDER BY s.name ASC`,
    [organizationId],
  );

  response.json({ suppliers: result.rows });
}

export async function createSupplier(request: Request, response: Response) {
  const actor = request.auth;
  const name = typeof request.body?.name === "string" ? request.body.name.trim() : "";
  const phone = typeof request.body?.phone === "string" && request.body.phone.trim() ? request.body.phone.trim() : null;
  const email = typeof request.body?.email === "string" && request.body.email.trim() ? request.body.email.trim().toLowerCase() : null;
  const address = typeof request.body?.address === "string" && request.body.address.trim() ? request.body.address.trim() : null;
  const status = request.body?.status === "INACTIVE" ? "INACTIVE" : "ACTIVE";

  if (!actor?.organizationId || name.length < 2 || name.length > 120) {
    response.status(400).json({ code: "INVALID_INPUT", message: "Supplier name must be 2–120 characters." });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");
    const id = randomUUID();
    const result = await connection.query(
      `INSERT INTO supplier (id, "organizationId", name, phone, email, address, status, "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
       RETURNING id, name, phone, email, address, status, "createdAt", "updatedAt"`,
      [id, actor.organizationId, name, phone, email, address, status],
    );
    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'supplier:create', 'supplier:manage', 'ALLOWED', $4::jsonb)`,
      [randomUUID(), actor.organizationId, actor.userId, JSON.stringify({ supplierId: id, name })],
    );
    await connection.query("COMMIT");
    response.status(201).json({ supplier: result.rows[0] });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

export async function updateSupplier(request: Request, response: Response) {
  const actor = request.auth;
  const supplierId = request.params.supplierId;
  const name = typeof request.body?.name === "string" ? request.body.name.trim() : "";
  const phone = typeof request.body?.phone === "string" && request.body.phone.trim() ? request.body.phone.trim() : null;
  const email = typeof request.body?.email === "string" && request.body.email.trim() ? request.body.email.trim().toLowerCase() : null;
  const address = typeof request.body?.address === "string" && request.body.address.trim() ? request.body.address.trim() : null;
  const status = request.body?.status === "INACTIVE" ? "INACTIVE" : "ACTIVE";

  if (!actor?.organizationId || typeof supplierId !== "string" || name.length < 2 || name.length > 120) {
    response.status(400).json({ code: "INVALID_INPUT", message: "Provide a valid supplier and name (2–120 chars)." });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");
    const result = await connection.query(
      `UPDATE supplier
       SET name = $1, phone = $2, email = $3, address = $4, status = $5, "updatedAt" = NOW()
       WHERE id = $6 AND "organizationId" = $7
       RETURNING id, name, phone, email, address, status, "createdAt", "updatedAt"`,
      [name, phone, email, address, status, supplierId, actor.organizationId],
    );
    if (!result.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({ code: "SUPPLIER_NOT_FOUND", message: "Supplier not found." });
      return;
    }
    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'supplier:update', 'supplier:manage', 'ALLOWED', $4::jsonb)`,
      [randomUUID(), actor.organizationId, actor.userId, JSON.stringify({ supplierId, name, status })],
    );
    await connection.query("COMMIT");
    response.json({ supplier: result.rows[0] });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

export async function deleteSupplier(request: Request, response: Response) {
  const actor = request.auth;
  const supplierId = request.params.supplierId;
  if (!actor?.organizationId || typeof supplierId !== "string") {
    response.status(400).json({ code: "INVALID_INPUT", message: "A valid supplier ID is required." });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");
    const deleted = await connection.query<{ name: string }>(
      `DELETE FROM supplier WHERE id = $1 AND "organizationId" = $2 RETURNING name`,
      [supplierId, actor.organizationId],
    );
    if (!deleted.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({ code: "SUPPLIER_NOT_FOUND", message: "Supplier not found." });
      return;
    }
    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'supplier:delete', 'supplier:manage', 'ALLOWED', $4::jsonb)`,
      [randomUUID(), actor.organizationId, actor.userId, JSON.stringify({ supplierId, name: deleted.rows[0].name })],
    );
    await connection.query("COMMIT");
    response.status(204).end();
  } catch (error) {
    await connection.query("ROLLBACK");
    if (isPgError(error, "23503")) {
      response.status(409).json({
        code: "SUPPLIER_IN_USE",
        message: "Supplier has purchase orders or payments and cannot be deleted.",
      });
      return;
    }
    throw error;
  } finally {
    connection.release();
  }
}

// =============================================================================
// Purchase Orders
// =============================================================================

export async function listPurchaseOrders(request: Request, response: Response) {
  const organizationId = request.auth?.organizationId;
  if (!organizationId) {
    response.status(403).json({ code: "PERMISSION_DENIED", message: "A tenant user is required." });
    return;
  }

  const poResult = await getPool().query(
    `SELECT po.id, po."poNumber", po."supplierId", s.name AS "supplierName",
            po.status, po.notes, po."totalAmount"::float8 AS "totalAmount",
            po."createdBy", uc.name AS "createdByName",
            po."approvedBy", ua.name AS "approvedByName", po."approvedAt",
            po."createdAt", po."updatedAt"
     FROM purchase_order po
     JOIN supplier s ON s.id = po."supplierId" AND s."organizationId" = $1
     JOIN "user" uc ON uc.id = po."createdBy"
     LEFT JOIN "user" ua ON ua.id = po."approvedBy"
     WHERE po."organizationId" = $1
     ORDER BY po."createdAt" DESC`,
    [organizationId],
  );

  const itemsResult = await getPool().query(
    `SELECT poi.id, poi."purchaseOrderId", poi."productId",
            p.name AS "productName", p.sku, p.unit,
            poi."orderedQty", poi."receivedQty",
            poi."unitCost"::float8 AS "unitCost",
            poi."lineTotal"::float8 AS "lineTotal"
     FROM purchase_order_item poi
     JOIN purchase_order po ON po.id = poi."purchaseOrderId"
     JOIN product p ON p.id = poi."productId"
     WHERE po."organizationId" = $1`,
    [organizationId],
  );

  const itemsByPo = new Map<string, typeof itemsResult.rows>();
  for (const item of itemsResult.rows) {
    const list = itemsByPo.get(item.purchaseOrderId) ?? [];
    list.push(item);
    itemsByPo.set(item.purchaseOrderId, list);
  }

  response.json({
    purchaseOrders: poResult.rows.map((po) => ({
      ...po,
      items: itemsByPo.get(po.id) ?? [],
    })),
  });
}

export async function createPurchaseOrder(request: Request, response: Response) {
  const actor = request.auth;
  const supplierId = typeof request.body?.supplierId === "string" ? request.body.supplierId.trim() : "";
  const notes = typeof request.body?.notes === "string" && request.body.notes.trim() ? request.body.notes.trim() : null;
  const rawItems = Array.isArray(request.body?.items) ? request.body.items : [];

  if (!actor?.organizationId || !supplierId || rawItems.length === 0) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Provide a supplier and at least one line item.",
    });
    return;
  }

  const parsedItems: Array<{ productId: string; orderedQty: number; unitCost: number; lineTotal: number }> = [];
  for (const raw of rawItems) {
    const productId = typeof raw?.productId === "string" ? raw.productId.trim() : "";
    const orderedQty = Number(raw?.orderedQty);
    const unitCost = Number(raw?.unitCost);
    if (
      !productId ||
      !Number.isInteger(orderedQty) ||
      orderedQty <= 0 ||
      !Number.isFinite(unitCost) ||
      unitCost < 0
    ) {
      response.status(400).json({
        code: "INVALID_INPUT",
        message: "Each PO item needs a valid product, positive integer quantity, and non-negative unit cost.",
      });
      return;
    }
    const cost4 = round4(unitCost);
    parsedItems.push({
      productId,
      orderedQty,
      unitCost: cost4,
      lineTotal: round2(orderedQty * cost4),
    });
  }

  const totalAmount = round2(parsedItems.reduce((sum, item) => sum + item.lineTotal, 0));
  const poId = randomUUID();
  const poNumber = generateDocNumber("PO");

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");

    const sup = await connection.query<{ id: string }>(
      `SELECT id FROM supplier WHERE id = $1 AND "organizationId" = $2`,
      [supplierId, actor.organizationId],
    );
    if (!sup.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({ code: "SUPPLIER_NOT_FOUND", message: "Supplier not found." });
      return;
    }

    for (const item of parsedItems) {
      const prod = await connection.query<{ id: string }>(
        `SELECT id FROM product WHERE id = $1 AND "organizationId" = $2`,
        [item.productId, actor.organizationId],
      );
      if (!prod.rows[0]) {
        await connection.query("ROLLBACK");
        response.status(404).json({ code: "PRODUCT_NOT_FOUND", message: "One or more products were not found." });
        return;
      }
    }

    await connection.query(
      `INSERT INTO purchase_order (
         id, "organizationId", "supplierId", "poNumber", status, notes, "totalAmount", "createdBy", "updatedAt"
       ) VALUES ($1, $2, $3, $4, 'PENDING_APPROVAL', $5, $6, $7, NOW())`,
      [poId, actor.organizationId, supplierId, poNumber, notes, totalAmount, actor.userId],
    );

    for (const item of parsedItems) {
      await connection.query(
        `INSERT INTO purchase_order_item (
           id, "purchaseOrderId", "productId", "orderedQty", "receivedQty", "unitCost", "lineTotal"
         ) VALUES ($1, $2, $3, $4, 0, $5, $6)`,
        [randomUUID(), poId, item.productId, item.orderedQty, item.unitCost, item.lineTotal],
      );
    }

    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'purchase_order:create', 'purchase_order:create', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ purchaseOrderId: poId, poNumber, supplierId, totalAmount }),
      ],
    );

    await connection.query("COMMIT");
    response.status(201).json({ id: poId, poNumber, status: "PENDING_APPROVAL", totalAmount });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

export async function approvePurchaseOrder(request: Request, response: Response) {
  const actor = request.auth;
  const poId = request.params.poId;
  if (!actor?.organizationId || typeof poId !== "string") {
    response.status(400).json({ code: "INVALID_INPUT", message: "A valid purchase order ID is required." });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");
    const po = await connection.query<{ status: string; poNumber: string }>(
      `SELECT status, "poNumber" FROM purchase_order
       WHERE id = $1 AND "organizationId" = $2 FOR UPDATE`,
      [poId, actor.organizationId],
    );
    if (!po.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({ code: "PO_NOT_FOUND", message: "Purchase order not found." });
      return;
    }
    if (po.rows[0].status !== "DRAFT" && po.rows[0].status !== "PENDING_APPROVAL") {
      await connection.query("ROLLBACK");
      response.status(409).json({
        code: "INVALID_STATE",
        message: "Only Draft or Pending Approval purchase orders can be approved.",
      });
      return;
    }

    await connection.query(
      `UPDATE purchase_order
       SET status = 'APPROVED', "approvedBy" = $1, "approvedAt" = NOW(), "updatedAt" = NOW()
       WHERE id = $2 AND "organizationId" = $3`,
      [actor.userId, poId, actor.organizationId],
    );
    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'purchase_order:approve', 'purchase_order:approve', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ purchaseOrderId: poId, poNumber: po.rows[0].poNumber }),
      ],
    );
    await connection.query("COMMIT");
    response.json({ id: poId, status: "APPROVED" });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

// =============================================================================
// GRN (Goods Received Note — Transactional Stock, Ledger, Cost Layer & WAC)
// =============================================================================

export async function listGrns(request: Request, response: Response) {
  const organizationId = request.auth?.organizationId;
  if (!organizationId) {
    response.status(403).json({ code: "PERMISSION_DENIED", message: "A tenant user is required." });
    return;
  }

  const grnResult = await getPool().query(
    `SELECT g.id, g."grnNumber", g."purchaseOrderId", po."poNumber",
            g."warehouseId", w.name AS "warehouseName",
            g.notes, u.name AS "receivedByName", g."receivedAt",
            COALESCE((SELECT SUM(gi."receivedQty") FROM grn_item gi WHERE gi."grnId" = g.id), 0)::int AS "totalReceived",
            COALESCE((SELECT SUM(gi."damagedQty") FROM grn_item gi WHERE gi."grnId" = g.id), 0)::int AS "totalDamaged"
     FROM grn g
     JOIN purchase_order po ON po.id = g."purchaseOrderId"
     JOIN warehouse w ON w.id = g."warehouseId"
     JOIN "user" u ON u.id = g."receivedBy"
     WHERE g."organizationId" = $1
     ORDER BY g."receivedAt" DESC`,
    [organizationId],
  );

  response.json({ grns: grnResult.rows });
}

export async function receiveGrn(request: Request, response: Response) {
  const actor = request.auth;
  const purchaseOrderId = typeof request.body?.purchaseOrderId === "string" ? request.body.purchaseOrderId.trim() : "";
  const warehouseId = typeof request.body?.warehouseId === "string" ? request.body.warehouseId.trim() : "";
  const notes = typeof request.body?.notes === "string" && request.body.notes.trim() ? request.body.notes.trim() : null;
  const rawItems = Array.isArray(request.body?.items) ? request.body.items : [];

  if (!actor?.organizationId || !purchaseOrderId || !warehouseId || rawItems.length === 0) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Provide an approved purchase order, target warehouse, and at least one received item.",
    });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");

    const poRes = await connection.query<{ id: string; status: string; poNumber: string }>(
      `SELECT id, status, "poNumber" FROM purchase_order
       WHERE id = $1 AND "organizationId" = $2 FOR UPDATE`,
      [purchaseOrderId, actor.organizationId],
    );
    const po = poRes.rows[0];
    if (!po) {
      await connection.query("ROLLBACK");
      response.status(404).json({ code: "PO_NOT_FOUND", message: "Purchase order not found." });
      return;
    }
    if (po.status !== "APPROVED" && po.status !== "PARTIALLY_RECEIVED") {
      await connection.query("ROLLBACK");
      response.status(409).json({
        code: "PO_NOT_APPROVED",
        message: "Only approved purchase orders can be received.",
      });
      return;
    }

    const whRes = await connection.query<{ id: string }>(
      `SELECT id FROM warehouse WHERE id = $1 AND "organizationId" = $2 AND status = 'ACTIVE'`,
      [warehouseId, actor.organizationId],
    );
    if (!whRes.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({ code: "WAREHOUSE_NOT_FOUND", message: "Active warehouse not found." });
      return;
    }

    const poItemsRes = await connection.query<{
      id: string;
      productId: string;
      orderedQty: number;
      receivedQty: number;
      unitCost: string;
    }>(
      `SELECT id, "productId", "orderedQty", "receivedQty", "unitCost"::text
       FROM purchase_order_item WHERE "purchaseOrderId" = $1 FOR UPDATE`,
      [purchaseOrderId],
    );
    const poItemMap = new Map(poItemsRes.rows.map((row) => [row.id, row]));

    const grnId = randomUUID();
    const grnNumber = generateDocNumber("GRN");
    await connection.query(
      `INSERT INTO grn (id, "organizationId", "purchaseOrderId", "warehouseId", "grnNumber", notes, "receivedBy", "receivedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
      [grnId, actor.organizationId, purchaseOrderId, warehouseId, grnNumber, notes, actor.userId],
    );

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    let processedCount = 0;
    for (const raw of rawItems) {
      const poItemId = typeof raw?.purchaseOrderItemId === "string" ? raw.purchaseOrderItemId.trim() : "";
      const receivedQty = Number(raw?.receivedQty ?? 0);
      const damagedQty = Number(raw?.damagedQty ?? 0);
      const batchNo =
        typeof raw?.batchNo === "string" && raw.batchNo.trim()
          ? raw.batchNo.trim()
          : `${grnNumber}-${processedCount + 1}`;
      const expiryRaw = typeof raw?.expiryDate === "string" && raw.expiryDate.trim() ? raw.expiryDate.trim() : null;
      const expiryDate = expiryRaw ? new Date(expiryRaw) : null;

      const poItem = poItemMap.get(poItemId);
      if (!poItem) {
        await connection.query("ROLLBACK");
        response.status(400).json({ code: "INVALID_INPUT", message: "Invalid purchase order line item." });
        return;
      }
      if (
        !Number.isInteger(receivedQty) ||
        receivedQty < 0 ||
        !Number.isInteger(damagedQty) ||
        damagedQty < 0
      ) {
        await connection.query("ROLLBACK");
        response.status(400).json({ code: "INVALID_INPUT", message: "Quantities must be non-negative integers." });
        return;
      }
      if (receivedQty === 0 && damagedQty === 0) continue;

      const remaining = poItem.orderedQty - poItem.receivedQty;
      if (receivedQty + damagedQty > remaining) {
        await connection.query("ROLLBACK");
        response.status(409).json({
          code: "OVER_RECEIPT",
          message: `Cannot receive ${receivedQty + damagedQty} units; only ${remaining} units remain on this PO line.`,
        });
        return;
      }

      if (expiryDate && Number.isNaN(expiryDate.getTime())) {
        await connection.query("ROLLBACK");
        response.status(400).json({ code: "INVALID_INPUT", message: "Invalid expiry date." });
        return;
      }

      const unitCost = round4(
        raw?.unitCost !== undefined && Number.isFinite(Number(raw.unitCost)) && Number(raw.unitCost) >= 0
          ? Number(raw.unitCost)
          : Number(poItem.unitCost),
      );
      const isExpired = expiryDate !== null && expiryDate < todayStart;
      const batchStatus = isExpired ? "EXPIRED" : receivedQty > 0 ? "AVAILABLE" : "DAMAGED";
      const batchId = randomUUID();

      await connection.query(
        `INSERT INTO stock_batch (
           id, "organizationId", "productId", "warehouseId", "batchNo", "expiryDate", status, "receivedAt", "updatedAt"
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())`,
        [batchId, actor.organizationId, poItem.productId, warehouseId, batchNo, expiryDate, batchStatus],
      );

      await connection.query(
        `INSERT INTO grn_item (
           id, "grnId", "purchaseOrderItemId", "productId", "batchId",
           "receivedQty", "damagedQty", "batchNo", "expiryDate", "unitCost"
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [randomUUID(), grnId, poItem.id, poItem.productId, batchId, receivedQty, damagedQty, batchNo, expiryDate, unitCost],
      );

      const availableAdd = isExpired ? 0 : receivedQty;
      const expiredAdd = isExpired ? receivedQty : 0;

      // Update WAC avgUnitCost on product BEFORE inserting new cost layer/balance
      if (availableAdd > 0) {
        const prevQtyRes = await connection.query<{ qty: string; avg: string }>(
          `SELECT
             COALESCE((SELECT SUM(sb."availableQty") FROM stock_balance sb
                       WHERE sb."organizationId" = $1 AND sb."productId" = $2), 0)::text AS qty,
             p."avgUnitCost"::text AS avg
           FROM product p
           WHERE p.id = $2 AND p."organizationId" = $1
           FOR UPDATE`,
          [actor.organizationId, poItem.productId],
        );
        const prevQty = Number(prevQtyRes.rows[0]?.qty ?? "0");
        const prevAvg = Number(prevQtyRes.rows[0]?.avg ?? "0");
        const newAvg =
          prevQty + availableAdd > 0
            ? round4((prevQty * prevAvg + availableAdd * unitCost) / (prevQty + availableAdd))
            : unitCost;

        await connection.query(
          `UPDATE product SET "avgUnitCost" = $1, "updatedAt" = NOW()
           WHERE id = $2 AND "organizationId" = $3`,
          [newAvg, poItem.productId, actor.organizationId],
        );
      }

      // Insert stock balance for this batch
      await connection.query(
        `INSERT INTO stock_balance (
           id, "organizationId", "productId", "warehouseId", "batchId",
           "availableQty", "reservedQty", "damagedQty", "blockedQty", "inTransitQty", "expiredQty", "updatedAt"
         ) VALUES ($1, $2, $3, $4, $5, $6, 0, $7, 0, 0, $8, NOW())`,
        [randomUUID(), actor.organizationId, poItem.productId, warehouseId, batchId, availableAdd, damagedQty, expiredAdd],
      );

      // Append stock ledger entry
      await connection.query(
        `INSERT INTO stock_ledger (
           id, "organizationId", "productId", "warehouseId", "batchId",
           "movementType", qty, "unitCost", "refType", "refId", reason, "userId"
         ) VALUES ($1, $2, $3, $4, $5, 'GRN_RECEIVE', $6, $7, 'GRN', $8, $9, $10)`,
        [
          randomUUID(),
          actor.organizationId,
          poItem.productId,
          warehouseId,
          batchId,
          receivedQty + damagedQty,
          unitCost,
          grnId,
          `GRN ${grnNumber} (${receivedQty} good, ${damagedQty} damaged)`,
          actor.userId,
        ],
      );

      // Create FIFO cost layer for sellable received stock
      if (availableAdd > 0) {
        await connection.query(
          `INSERT INTO cost_layer (
             id, "organizationId", "productId", "warehouseId", "batchId",
             "receivedQty", "remainingQty", "unitCost", "receivedAt"
           ) VALUES ($1, $2, $3, $4, $5, $6, $6, $7, NOW())`,
          [randomUUID(), actor.organizationId, poItem.productId, warehouseId, batchId, availableAdd, unitCost],
        );
      }

      // Update PO item receivedQty
      await connection.query(
        `UPDATE purchase_order_item
         SET "receivedQty" = "receivedQty" + $1
         WHERE id = $2`,
        [receivedQty + damagedQty, poItem.id],
      );
      poItem.receivedQty += receivedQty + damagedQty;
      processedCount += 1;
    }

    if (processedCount === 0) {
      await connection.query("ROLLBACK");
      response.status(400).json({
        code: "INVALID_INPUT",
        message: "At least one item must have a received or damaged quantity greater than 0.",
      });
      return;
    }

    const allReceived = poItemsRes.rows.every((item) => item.receivedQty >= item.orderedQty);
    const nextStatus = allReceived ? "RECEIVED" : "PARTIALLY_RECEIVED";

    await connection.query(
      `UPDATE purchase_order SET status = $1, "updatedAt" = NOW() WHERE id = $2`,
      [nextStatus, purchaseOrderId],
    );

    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'grn:receive', 'grn:create', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ grnId, grnNumber, purchaseOrderId, poStatus: nextStatus, lines: processedCount }),
      ],
    );

    await connection.query("COMMIT");
    response.status(201).json({ id: grnId, grnNumber, purchaseOrderStatus: nextStatus });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

// =============================================================================
// Supplier Payments (Manual record — no gateway in MVP)
// =============================================================================

export async function listSupplierPayments(request: Request, response: Response) {
  const organizationId = request.auth?.organizationId;
  if (!organizationId) {
    response.status(403).json({ code: "PERMISSION_DENIED", message: "A tenant user is required." });
    return;
  }

  const result = await getPool().query(
    `SELECT sp.id, sp."supplierId", s.name AS "supplierName",
            sp."purchaseOrderId", po."poNumber",
            sp.amount::float8 AS amount, sp.method, sp.reference,
            sp."paidAt", u.name AS "recordedByName", sp."createdAt"
     FROM supplier_payment sp
     JOIN supplier s ON s.id = sp."supplierId"
     LEFT JOIN purchase_order po ON po.id = sp."purchaseOrderId"
     JOIN "user" u ON u.id = sp."recordedBy"
     WHERE sp."organizationId" = $1
     ORDER BY sp."paidAt" DESC`,
    [organizationId],
  );

  response.json({ payments: result.rows });
}

export async function createSupplierPayment(request: Request, response: Response) {
  const actor = request.auth;
  const supplierId = typeof request.body?.supplierId === "string" ? request.body.supplierId.trim() : "";
  const purchaseOrderId =
    typeof request.body?.purchaseOrderId === "string" && request.body.purchaseOrderId.trim()
      ? request.body.purchaseOrderId.trim()
      : null;
  const amount = Number(request.body?.amount);
  const method = typeof request.body?.method === "string" && request.body.method.trim() ? request.body.method.trim() : "BANK";
  const reference = typeof request.body?.reference === "string" && request.body.reference.trim() ? request.body.reference.trim() : null;

  if (!actor?.organizationId || !supplierId || !Number.isFinite(amount) || amount <= 0) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Provide a supplier and a positive payment amount.",
    });
    return;
  }

  const roundedAmount = round2(amount);
  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");

    const sup = await connection.query<{ id: string }>(
      `SELECT id FROM supplier WHERE id = $1 AND "organizationId" = $2`,
      [supplierId, actor.organizationId],
    );
    if (!sup.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({ code: "SUPPLIER_NOT_FOUND", message: "Supplier not found." });
      return;
    }

    if (purchaseOrderId) {
      const po = await connection.query<{ id: string }>(
        `SELECT id FROM purchase_order WHERE id = $1 AND "organizationId" = $2 AND "supplierId" = $3`,
        [purchaseOrderId, actor.organizationId, supplierId],
      );
      if (!po.rows[0]) {
        await connection.query("ROLLBACK");
        response.status(404).json({ code: "PO_NOT_FOUND", message: "Purchase order not found for this supplier." });
        return;
      }
    }

    const id = randomUUID();
    const result = await connection.query(
      `INSERT INTO supplier_payment (
         id, "organizationId", "supplierId", "purchaseOrderId", amount, method, reference, "paidAt", "recordedBy"
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), $8)
       RETURNING id, "supplierId", "purchaseOrderId", amount::float8 AS amount, method, reference, "paidAt"`,
      [id, actor.organizationId, supplierId, purchaseOrderId, roundedAmount, method, reference, actor.userId],
    );

    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1, $2, $3, 'supplier_payment:create', 'supplier_payment:create', 'ALLOWED', $4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ paymentId: id, supplierId, purchaseOrderId, amount: roundedAmount, method }),
      ],
    );

    await connection.query("COMMIT");
    response.status(201).json({ payment: result.rows[0] });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}
