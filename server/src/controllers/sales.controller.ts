import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { getPool } from "../config/db";

function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function generateDocNumber(prefix: string) {
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  return `${prefix}-${stamp}-${randomUUID().slice(0, 6).toUpperCase()}`;
}

export async function listSalesOrders(request: Request, response: Response) {
  const organizationId = request.auth?.organizationId;
  if (!organizationId) {
    response.status(403).json({ code: "PERMISSION_DENIED", message: "A tenant user is required." });
    return;
  }

  const ordersRes = await getPool().query(
    `SELECT so.id, so."orderNumber", so."customerName", so."customerPhone",
            so."warehouseId", w.name AS "warehouseName",
            so.status, so."totalAmount"::float8 AS "totalAmount",
            so."totalCogs"::float8 AS "totalCogs", so.notes,
            u.name AS "createdByName", so."createdAt", so."updatedAt"
     FROM sales_order so
     JOIN warehouse w ON w.id = so."warehouseId"
     JOIN "user" u ON u.id = so."createdBy"
     WHERE so."organizationId" = $1
     ORDER BY so."createdAt" DESC`,
    [organizationId],
  );

  const itemsRes = await getPool().query(
    `SELECT soi.id, soi."salesOrderId", soi."productId",
            p.name AS "productName", p.sku, p.unit,
            soi."orderedQty", soi."reservedQty", soi."dispatchedQty", soi."backorderQty",
            soi."unitPrice"::float8 AS "unitPrice",
            soi."lineTotal"::float8 AS "lineTotal",
            soi."cogsAmount"::float8 AS "cogsAmount"
     FROM sales_order_item soi
     JOIN sales_order so ON so.id = soi."salesOrderId"
     JOIN product p ON p.id = soi."productId"
     WHERE so."organizationId" = $1`,
    [organizationId],
  );

  const byOrder = new Map<string, typeof itemsRes.rows>();
  for (const item of itemsRes.rows) {
    const list = byOrder.get(item.salesOrderId) ?? [];
    list.push(item);
    byOrder.set(item.salesOrderId, list);
  }

  // AUTHZ-05: COGS and profit are only returned to Owner and Finance Officer.
  const actor = request.auth;
  const canSeeProfit =
    actor?.role === "OWNER" || actor?.role === "FINANCE_OFFICER";

  response.json({
    orders: ordersRes.rows.map((order) => {
      const items = (byOrder.get(order.id) ?? []).map((item) =>
        canSeeProfit ? item : { ...item, cogsAmount: null },
      );
      if (canSeeProfit) {
        return {
          ...order,
          grossProfit: round2(Number(order.totalAmount) - Number(order.totalCogs)),
          items,
        };
      }
      return {
        ...order,
        totalCogs: null,
        grossProfit: null,
        items,
      };
    }),
  });
}

export async function createSalesOrder(request: Request, response: Response) {
  const actor = request.auth;
  const warehouseId = typeof request.body?.warehouseId === "string" ? request.body.warehouseId.trim() : "";
  const customerName = typeof request.body?.customerName === "string" ? request.body.customerName.trim() : "";
  const customerPhone = typeof request.body?.customerPhone === "string" && request.body.customerPhone.trim() ? request.body.customerPhone.trim() : null;
  const notes = typeof request.body?.notes === "string" && request.body.notes.trim() ? request.body.notes.trim() : null;
  const rawItems = Array.isArray(request.body?.items) ? request.body.items : [];

  if (!actor?.organizationId || !warehouseId || customerName.length < 2 || rawItems.length === 0) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Provide a warehouse, customer name, and at least one line item.",
    });
    return;
  }

  const parsedItems: Array<{ productId: string; orderedQty: number; unitPrice: number; lineTotal: number }> = [];
  for (const raw of rawItems) {
    const productId = typeof raw?.productId === "string" ? raw.productId.trim() : "";
    const orderedQty = Number(raw?.orderedQty);
    const unitPrice = Number(raw?.unitPrice);
    if (
      !productId ||
      !Number.isInteger(orderedQty) ||
      orderedQty <= 0 ||
      !Number.isFinite(unitPrice) ||
      unitPrice < 0
    ) {
      response.status(400).json({
        code: "INVALID_INPUT",
        message: "Each order item needs a valid product, positive integer quantity, and non-negative price.",
      });
      return;
    }
    const price2 = round2(unitPrice);
    parsedItems.push({
      productId,
      orderedQty,
      unitPrice: price2,
      lineTotal: round2(orderedQty * price2),
    });
  }

  const totalAmount = round2(parsedItems.reduce((sum, i) => sum + i.lineTotal, 0));
  const orderId = randomUUID();
  const orderNumber = generateDocNumber("SO");

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");

    const wh = await connection.query<{ id: string }>(
      `SELECT id FROM warehouse WHERE id = $1 AND "organizationId" = $2 AND status = 'ACTIVE'`,
      [warehouseId, actor.organizationId],
    );
    if (!wh.rows[0]) {
      await connection.query("ROLLBACK");
      response.status(404).json({ code: "WAREHOUSE_NOT_FOUND", message: "Active warehouse not found." });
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
      `INSERT INTO sales_order (
         id, "organizationId", "warehouseId", "orderNumber", "customerName", "customerPhone",
         status, "totalAmount", "totalCogs", notes, "createdBy", "updatedAt"
       ) VALUES ($1,$2,$3,$4,$5,$6,'DRAFT',$7,0,$8,$9,NOW())`,
      [orderId, actor.organizationId, warehouseId, orderNumber, customerName, customerPhone, totalAmount, notes, actor.userId],
    );

    for (const item of parsedItems) {
      await connection.query(
        `INSERT INTO sales_order_item (
           id, "salesOrderId", "productId", "orderedQty", "reservedQty", "dispatchedQty", "backorderQty",
           "unitPrice", "lineTotal", "cogsAmount"
         ) VALUES ($1,$2,$3,$4,0,0,0,$5,$6,0)`,
        [randomUUID(), orderId, item.productId, item.orderedQty, item.unitPrice, item.lineTotal],
      );
    }

    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1,$2,$3,'sales_order:create','sales_order:create','ALLOWED',$4::jsonb)`,
      [randomUUID(), actor.organizationId, actor.userId, JSON.stringify({ orderId, orderNumber, customerName, totalAmount })],
    );

    await connection.query("COMMIT");
    response.status(201).json({ id: orderId, orderNumber, status: "DRAFT", totalAmount });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

export async function reserveSalesOrder(request: Request, response: Response) {
  const actor = request.auth;
  const orderId = request.params.orderId;
  if (!actor?.organizationId || typeof orderId !== "string") {
    response.status(400).json({ code: "INVALID_INPUT", message: "A valid sales order ID is required." });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");

    const orderRes = await connection.query<{ id: string; orderNumber: string; warehouseId: string; status: string }>(
      `SELECT id, "orderNumber", "warehouseId", status FROM sales_order
       WHERE id = $1 AND "organizationId" = $2 FOR UPDATE`,
      [orderId, actor.organizationId],
    );
    const order = orderRes.rows[0];
    if (!order) {
      await connection.query("ROLLBACK");
      response.status(404).json({ code: "ORDER_NOT_FOUND", message: "Sales order not found." });
      return;
    }
    if (order.status === "CANCELLED" || order.status === "DISPATCHED") {
      await connection.query("ROLLBACK");
      response.status(409).json({ code: "INVALID_STATE", message: "Cannot reserve a cancelled or fully dispatched order." });
      return;
    }

    const itemsRes = await connection.query<{
      id: string;
      productId: string;
      orderedQty: number;
      reservedQty: number;
      dispatchedQty: number;
    }>(
      `SELECT id, "productId", "orderedQty", "reservedQty", "dispatchedQty"
       FROM sales_order_item WHERE "salesOrderId" = $1 FOR UPDATE`,
      [orderId],
    );

    let hasBackorder = false;
    let totalReservedNow = 0;

    for (const item of itemsRes.rows) {
      let needed = item.orderedQty - item.dispatchedQty - item.reservedQty;
      if (needed <= 0) continue;

      // Lock ONLY eligible AVAILABLE, non-expired stock balances (FIFO by expiry/received)
      const balances = await connection.query<{ id: string; batchId: string | null; availableQty: number }>(
        `SELECT sb.id, sb."batchId", sb."availableQty"
         FROM stock_balance sb
         LEFT JOIN stock_batch b ON b.id = sb."batchId"
         WHERE sb."organizationId" = $1
           AND sb."warehouseId" = $2
           AND sb."productId" = $3
           AND sb."availableQty" > 0
           AND (b.id IS NULL OR (b.status = 'AVAILABLE' AND (b."expiryDate" IS NULL OR b."expiryDate" >= CURRENT_DATE)))
         ORDER BY b."expiryDate" ASC NULLS LAST, b."receivedAt" ASC NULLS LAST
         FOR UPDATE OF sb`,
        [actor.organizationId, order.warehouseId, item.productId],
      );

      let reservedForItem = 0;
      for (const bal of balances.rows) {
        if (needed <= 0) break;
        const take = Math.min(needed, bal.availableQty);
        await connection.query(
          `UPDATE stock_balance
           SET "availableQty" = "availableQty" - $1,
               "reservedQty" = "reservedQty" + $1,
               "updatedAt" = NOW()
           WHERE id = $2`,
          [take, bal.id],
        );
        await connection.query(
          `INSERT INTO stock_ledger (
             id, "organizationId", "productId", "warehouseId", "batchId",
             "movementType", qty, "refType", "refId", reason, "userId"
           ) VALUES ($1,$2,$3,$4,$5,'SALES_RESERVE',$6,'SALES_ORDER',$7,$8,$9)`,
          [
            randomUUID(),
            actor.organizationId,
            item.productId,
            order.warehouseId,
            bal.batchId,
            take,
            orderId,
            `Reserved for ${order.orderNumber}`,
            actor.userId,
          ],
        );
        needed -= take;
        reservedForItem += take;
      }

      const newBackorder = Math.max(0, needed);
      if (newBackorder > 0) hasBackorder = true;
      totalReservedNow += reservedForItem;

      await connection.query(
        `UPDATE sales_order_item
         SET "reservedQty" = "reservedQty" + $1,
             "backorderQty" = $2
         WHERE id = $3`,
        [reservedForItem, newBackorder, item.id],
      );
    }

    const nextStatus = hasBackorder ? "BACKORDERED" : "CONFIRMED";
    await connection.query(
      `UPDATE sales_order SET status = $1, "updatedAt" = NOW() WHERE id = $2`,
      [nextStatus, orderId],
    );

    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1,$2,$3,'sales_order:reserve','reservation:manage','ALLOWED',$4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ orderId, orderNumber: order.orderNumber, reservedNow: totalReservedNow, status: nextStatus }),
      ],
    );

    await connection.query("COMMIT");
    response.json({ id: orderId, status: nextStatus, reservedNow: totalReservedNow, hasBackorder });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

export async function dispatchSalesOrder(request: Request, response: Response) {
  const actor = request.auth;
  const orderId = request.params.orderId;
  const rawItems = Array.isArray(request.body?.items) ? request.body.items : [];

  if (!actor?.organizationId || typeof orderId !== "string") {
    response.status(400).json({ code: "INVALID_INPUT", message: "A valid sales order ID is required." });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");

    const orderRes = await connection.query<{ id: string; orderNumber: string; warehouseId: string; status: string }>(
      `SELECT id, "orderNumber", "warehouseId", status FROM sales_order
       WHERE id = $1 AND "organizationId" = $2 FOR UPDATE`,
      [orderId, actor.organizationId],
    );
    const order = orderRes.rows[0];
    if (!order) {
      await connection.query("ROLLBACK");
      response.status(404).json({ code: "ORDER_NOT_FOUND", message: "Sales order not found." });
      return;
    }
    if (order.status === "CANCELLED" || order.status === "DISPATCHED") {
      await connection.query("ROLLBACK");
      response.status(409).json({ code: "INVALID_STATE", message: "Order cannot be dispatched in its current status." });
      return;
    }

    const itemsRes = await connection.query<{
      id: string;
      productId: string;
      orderedQty: number;
      reservedQty: number;
      dispatchedQty: number;
    }>(
      `SELECT id, "productId", "orderedQty", "reservedQty", "dispatchedQty"
       FROM sales_order_item WHERE "salesOrderId" = $1 FOR UPDATE`,
      [orderId],
    );
    const itemMap = new Map(itemsRes.rows.map((r) => [r.id, r]));

    // Build dispatch plan: either specified items or all reserved remaining items
    const plan: Array<{ itemId: string; qty: number; batchId?: string }> =
      rawItems.length > 0
        ? rawItems.map((r: { salesOrderItemId?: unknown; dispatchQty?: unknown; batchId?: unknown }) => ({
            itemId: typeof r?.salesOrderItemId === "string" ? r.salesOrderItemId.trim() : "",
            qty: Number(r?.dispatchQty ?? 0),
            ...(typeof r?.batchId === "string" && r.batchId.trim() ? { batchId: r.batchId.trim() } : {}),
          }))
        : itemsRes.rows
            .filter((i) => i.reservedQty > 0)
            .map((i) => ({ itemId: i.id, qty: i.reservedQty }));

    if (plan.length === 0) {
      await connection.query("ROLLBACK");
      response.status(409).json({
        code: "NO_RESERVED_STOCK",
        message: "Reserve available stock before dispatching this order.",
      });
      return;
    }

    let totalCogsAdded = 0;
    let totalDispatchedNow = 0;

    for (const step of plan) {
      const item = itemMap.get(step.itemId);
      if (!item || !Number.isInteger(step.qty) || step.qty <= 0) {
        await connection.query("ROLLBACK");
        response.status(400).json({ code: "INVALID_INPUT", message: "Invalid dispatch line or quantity." });
        return;
      }

      if (step.qty > item.reservedQty) {
        await connection.query("ROLLBACK");
        response.status(409).json({
          code: "INSUFFICIENT_RESERVED",
          message: `Cannot dispatch ${step.qty}; only ${item.reservedQty} unit(s) are reserved for this line.`,
        });
        return;
      }

      // If caller specifies a batch, explicitly block expired/damaged/blocked/quarantine batches
      if (step.batchId) {
        const batchCheck = await connection.query<{ batchNo: string; status: string; expiryDate: Date | null }>(
          `SELECT "batchNo", status, "expiryDate" FROM stock_batch
           WHERE id = $1 AND "organizationId" = $2`,
          [step.batchId, actor.organizationId],
        );
        const batch = batchCheck.rows[0];
        if (!batch) {
          await connection.query("ROLLBACK");
          response.status(404).json({ code: "BATCH_NOT_FOUND", message: "Selected batch does not exist." });
          return;
        }
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const isExpiredByDate = batch.expiryDate !== null && new Date(batch.expiryDate) < todayStart;
        if (batch.status !== "AVAILABLE" || isExpiredByDate) {
          await connection.query("ROLLBACK");
          await connection.query(
            `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
             VALUES ($1,$2,$3,'sales_order:dispatch','dispatch:create','DENIED',$4::jsonb)`,
            [
              randomUUID(),
              actor.organizationId,
              actor.userId,
              JSON.stringify({ orderId, batchNo: batch.batchNo, batchStatus: batch.status, isExpiredByDate }),
            ],
          );
          response.status(409).json({
            code: "BATCH_NOT_DISPATCHABLE",
            message: `Batch ${batch.batchNo} cannot be dispatched (${isExpiredByDate ? "EXPIRED" : batch.status}).`,
          });
          return;
        }
      }

      // Deduct reservedQty from eligible balances
      let remainingToDeduct = step.qty;
      const balRes = await connection.query<{ id: string; batchId: string | null; reservedQty: number }>(
        `SELECT sb.id, sb."batchId", sb."reservedQty"
         FROM stock_balance sb
         LEFT JOIN stock_batch b ON b.id = sb."batchId"
         WHERE sb."organizationId" = $1
           AND sb."warehouseId" = $2
           AND sb."productId" = $3
           AND sb."reservedQty" > 0
           AND ($4::text IS NULL OR sb."batchId" = $4)
           AND (b.id IS NULL OR (b.status = 'AVAILABLE' AND (b."expiryDate" IS NULL OR b."expiryDate" >= CURRENT_DATE)))
         ORDER BY b."expiryDate" ASC NULLS LAST, b."receivedAt" ASC NULLS LAST
         FOR UPDATE OF sb`,
        [actor.organizationId, order.warehouseId, item.productId, step.batchId ?? null],
      );

      for (const bal of balRes.rows) {
        if (remainingToDeduct <= 0) break;
        const take = Math.min(remainingToDeduct, bal.reservedQty);
        await connection.query(
          `UPDATE stock_balance SET "reservedQty" = "reservedQty" - $1, "updatedAt" = NOW() WHERE id = $2`,
          [take, bal.id],
        );
        remainingToDeduct -= take;
      }

      if (remainingToDeduct > 0) {
        await connection.query("ROLLBACK");
        response.status(409).json({
          code: "BATCH_NOT_DISPATCHABLE",
          message: "Not enough eligible (non-expired, non-damaged, non-blocked) reserved stock to dispatch.",
        });
        return;
      }

      // Consume FIFO cost layers to compute exact COGS (skipping bad/expired batches)
      let cogsNeeded = step.qty;
      let lineCogs = 0;
      const layers = await connection.query<{ id: string; remainingQty: number; unitCost: string; batchId: string | null }>(
        `SELECT cl.id, cl."remainingQty", cl."unitCost"::text, cl."batchId"
         FROM cost_layer cl
         LEFT JOIN stock_batch b ON b.id = cl."batchId"
         WHERE cl."organizationId" = $1
           AND cl."productId" = $2
           AND cl."remainingQty" > 0
           AND (b.id IS NULL OR (b.status = 'AVAILABLE' AND (b."expiryDate" IS NULL OR b."expiryDate" >= CURRENT_DATE)))
         ORDER BY cl."receivedAt" ASC, cl."createdAt" ASC
         FOR UPDATE OF cl`,
        [actor.organizationId, item.productId],
      );

      for (const layer of layers.rows) {
        if (cogsNeeded <= 0) break;
        const consume = Math.min(cogsNeeded, layer.remainingQty);
        await connection.query(
          `UPDATE cost_layer SET "remainingQty" = "remainingQty" - $1 WHERE id = $2`,
          [consume, layer.id],
        );
        lineCogs += consume * Number(layer.unitCost);
        cogsNeeded -= consume;
      }

      const roundedLineCogs = round2(lineCogs);
      const effectiveUnitCost = step.qty > 0 ? round2(roundedLineCogs / step.qty) : 0;

      await connection.query(
        `INSERT INTO stock_ledger (
           id, "organizationId", "productId", "warehouseId",
           "movementType", qty, "unitCost", "refType", "refId", reason, "userId"
         ) VALUES ($1,$2,$3,$4,'SALES_DISPATCH',$5,$6,'SALES_ORDER',$7,$8,$9)`,
        [
          randomUUID(),
          actor.organizationId,
          item.productId,
          order.warehouseId,
          -step.qty,
          effectiveUnitCost,
          orderId,
          `Dispatched for ${order.orderNumber}`,
          actor.userId,
        ],
      );

      await connection.query(
        `UPDATE sales_order_item
         SET "reservedQty" = "reservedQty" - $1,
             "dispatchedQty" = "dispatchedQty" + $1,
             "cogsAmount" = "cogsAmount" + $2
         WHERE id = $3`,
        [step.qty, roundedLineCogs, item.id],
      );
      item.reservedQty -= step.qty;
      item.dispatchedQty += step.qty;
      totalCogsAdded = round2(totalCogsAdded + roundedLineCogs);
      totalDispatchedNow += step.qty;
    }

    const allDispatched = itemsRes.rows.every((i) => i.dispatchedQty >= i.orderedQty);
    const nextStatus = allDispatched ? "DISPATCHED" : "PARTIALLY_DISPATCHED";

    await connection.query(
      `UPDATE sales_order
       SET status = $1, "totalCogs" = "totalCogs" + $2, "updatedAt" = NOW()
       WHERE id = $3`,
      [nextStatus, totalCogsAdded, orderId],
    );

    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1,$2,$3,'sales_order:dispatch','dispatch:create','ALLOWED',$4::jsonb)`,
      [
        randomUUID(),
        actor.organizationId,
        actor.userId,
        JSON.stringify({ orderId, orderNumber: order.orderNumber, dispatchedNow: totalDispatchedNow, status: nextStatus }),
      ],
    );

    await connection.query("COMMIT");
    const canSeeProfit =
      actor.role === "OWNER" || actor.role === "FINANCE_OFFICER";
    response.json({
      id: orderId,
      status: nextStatus,
      dispatchedNow: totalDispatchedNow,
      cogsAdded: canSeeProfit ? totalCogsAdded : null,
    });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

export async function cancelSalesOrder(request: Request, response: Response) {
  const actor = request.auth;
  const orderId = request.params.orderId;
  if (!actor?.organizationId || typeof orderId !== "string") {
    response.status(400).json({ code: "INVALID_INPUT", message: "A valid sales order ID is required." });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");
    const orderRes = await connection.query<{ id: string; orderNumber: string; warehouseId: string; status: string }>(
      `SELECT id, "orderNumber", "warehouseId", status FROM sales_order
       WHERE id = $1 AND "organizationId" = $2 FOR UPDATE`,
      [orderId, actor.organizationId],
    );
    const order = orderRes.rows[0];
    if (!order) {
      await connection.query("ROLLBACK");
      response.status(404).json({ code: "ORDER_NOT_FOUND", message: "Sales order not found." });
      return;
    }
    if (order.status === "DISPATCHED" || order.status === "CANCELLED") {
      await connection.query("ROLLBACK");
      response.status(409).json({ code: "INVALID_STATE", message: "Order cannot be cancelled." });
      return;
    }

    const itemsRes = await connection.query<{ id: string; productId: string; reservedQty: number }>(
      `SELECT id, "productId", "reservedQty" FROM sales_order_item WHERE "salesOrderId" = $1 FOR UPDATE`,
      [orderId],
    );

    for (const item of itemsRes.rows) {
      let toRelease = item.reservedQty;
      if (toRelease <= 0) continue;

      const bals = await connection.query<{ id: string; batchId: string | null; reservedQty: number }>(
        `SELECT id, "batchId", "reservedQty" FROM stock_balance
         WHERE "organizationId" = $1 AND "warehouseId" = $2 AND "productId" = $3 AND "reservedQty" > 0
         FOR UPDATE`,
        [actor.organizationId, order.warehouseId, item.productId],
      );
      for (const bal of bals.rows) {
        if (toRelease <= 0) break;
        const release = Math.min(toRelease, bal.reservedQty);
        await connection.query(
          `UPDATE stock_balance SET "reservedQty" = "reservedQty" - $1, "availableQty" = "availableQty" + $1, "updatedAt" = NOW() WHERE id = $2`,
          [release, bal.id],
        );
        await connection.query(
          `INSERT INTO stock_ledger (
             id, "organizationId", "productId", "warehouseId", "batchId",
             "movementType", qty, "refType", "refId", reason, "userId"
           ) VALUES ($1,$2,$3,$4,$5,'SALES_UNRESERVE',$6,'SALES_ORDER',$7,$8,$9)`,
          [randomUUID(), actor.organizationId, item.productId, order.warehouseId, bal.batchId, release, orderId, `Cancelled ${order.orderNumber}`, actor.userId],
        );
        toRelease -= release;
      }

      await connection.query(
        `UPDATE sales_order_item SET "reservedQty" = 0, "backorderQty" = 0 WHERE id = $1`,
        [item.id],
      );
    }

    await connection.query(`UPDATE sales_order SET status = 'CANCELLED', "updatedAt" = NOW() WHERE id = $1`, [orderId]);
    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1,$2,$3,'sales_order:cancel','sales_order:update','ALLOWED',$4::jsonb)`,
      [randomUUID(), actor.organizationId, actor.userId, JSON.stringify({ orderId, orderNumber: order.orderNumber })],
    );

    await connection.query("COMMIT");
    response.json({ id: orderId, status: "CANCELLED" });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}
