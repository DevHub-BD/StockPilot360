import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { getPool } from "../config/db";

function generateDocNumber(prefix: string) {
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  return `${prefix}-${stamp}-${randomUUID().slice(0, 6).toUpperCase()}`;
}

export async function listTransfers(request: Request, response: Response) {
  const organizationId = request.auth?.organizationId;
  if (!organizationId) {
    response.status(403).json({ code: "PERMISSION_DENIED", message: "A tenant user is required." });
    return;
  }

  const transfersRes = await getPool().query(
    `SELECT t.id, t."transferNumber",
            t."fromWarehouseId", wf.name AS "fromWarehouseName",
            t."toWarehouseId", wt.name AS "toWarehouseName",
            t.status, t.notes,
            ur.name AS "requestedByName",
            ua.name AS "approvedByName",
            t."approvedAt", t."dispatchedAt", t."receivedAt",
            t."createdAt", t."updatedAt"
     FROM transfer t
     JOIN warehouse wf ON wf.id = t."fromWarehouseId"
     JOIN warehouse wt ON wt.id = t."toWarehouseId"
     JOIN "user" ur ON ur.id = t."requestedBy"
     LEFT JOIN "user" ua ON ua.id = t."approvedBy"
     WHERE t."organizationId" = $1
     ORDER BY t."createdAt" DESC`,
    [organizationId],
  );

  const itemsRes = await getPool().query(
    `SELECT ti.id, ti."transferId", ti."productId",
            p.name AS "productName", p.sku, p.unit,
            ti."requestedQty", ti."dispatchedQty", ti."receivedQty", ti."discrepancyNote"
     FROM transfer_item ti
     JOIN transfer t ON t.id = ti."transferId"
     JOIN product p ON p.id = ti."productId"
     WHERE t."organizationId" = $1`,
    [organizationId],
  );

  const byTransfer = new Map<string, typeof itemsRes.rows>();
  for (const item of itemsRes.rows) {
    const list = byTransfer.get(item.transferId) ?? [];
    list.push(item);
    byTransfer.set(item.transferId, list);
  }

  response.json({
    transfers: transfersRes.rows.map((t) => ({
      ...t,
      items: byTransfer.get(t.id) ?? [],
    })),
  });
}

export async function createTransfer(request: Request, response: Response) {
  const actor = request.auth;
  const fromWarehouseId = typeof request.body?.fromWarehouseId === "string" ? request.body.fromWarehouseId.trim() : "";
  const toWarehouseId = typeof request.body?.toWarehouseId === "string" ? request.body.toWarehouseId.trim() : "";
  const notes = typeof request.body?.notes === "string" && request.body.notes.trim() ? request.body.notes.trim() : null;
  const rawItems = Array.isArray(request.body?.items) ? request.body.items : [];

  if (!actor?.organizationId || !fromWarehouseId || !toWarehouseId || rawItems.length === 0) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Provide source godown, destination godown, and at least one item.",
    });
    return;
  }

  if (fromWarehouseId === toWarehouseId) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Source and destination godowns must be different.",
    });
    return;
  }

  const parsedItems: Array<{ productId: string; requestedQty: number }> = [];
  for (const raw of rawItems) {
    const productId = typeof raw?.productId === "string" ? raw.productId.trim() : "";
    const requestedQty = Number(raw?.requestedQty);
    if (!productId || !Number.isInteger(requestedQty) || requestedQty <= 0) {
      response.status(400).json({
        code: "INVALID_INPUT",
        message: "Each transfer item requires a valid product and positive integer quantity.",
      });
      return;
    }
    parsedItems.push({ productId, requestedQty });
  }

  const transferId = randomUUID();
  const transferNumber = generateDocNumber("TRF");
  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");

    const whs = await connection.query<{ id: string }>(
      `SELECT id FROM warehouse WHERE "organizationId" = $1 AND id = ANY($2::text[]) AND status = 'ACTIVE'`,
      [actor.organizationId, [fromWarehouseId, toWarehouseId]],
    );
    if (whs.rows.length !== 2) {
      await connection.query("ROLLBACK");
      response.status(404).json({ code: "WAREHOUSE_NOT_FOUND", message: "Both source and destination godowns must exist and be active." });
      return;
    }

    await connection.query(
      `INSERT INTO transfer (
         id, "organizationId", "transferNumber", "fromWarehouseId", "toWarehouseId",
         status, notes, "requestedBy", "updatedAt"
       ) VALUES ($1,$2,$3,$4,$5,'REQUESTED',$6,$7,NOW())`,
      [transferId, actor.organizationId, transferNumber, fromWarehouseId, toWarehouseId, notes, actor.userId],
    );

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
      await connection.query(
        `INSERT INTO transfer_item (id, "transferId", "productId", "requestedQty", "dispatchedQty", "receivedQty")
         VALUES ($1,$2,$3,$4,0,0)`,
        [randomUUID(), transferId, item.productId, item.requestedQty],
      );
    }

    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1,$2,$3,'transfer:create','transfer:create','ALLOWED',$4::jsonb)`,
      [randomUUID(), actor.organizationId, actor.userId, JSON.stringify({ transferId, transferNumber, fromWarehouseId, toWarehouseId })],
    );

    await connection.query("COMMIT");
    response.status(201).json({ id: transferId, transferNumber, status: "REQUESTED" });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

export async function approveTransfer(request: Request, response: Response) {
  const actor = request.auth;
  const transferId = request.params.transferId;
  if (!actor?.organizationId || typeof transferId !== "string") {
    response.status(400).json({ code: "INVALID_INPUT", message: "A valid transfer ID is required." });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");
    const trfRes = await connection.query<{ status: string; transferNumber: string }>(
      `SELECT status, "transferNumber" FROM transfer WHERE id = $1 AND "organizationId" = $2 FOR UPDATE`,
      [transferId, actor.organizationId],
    );
    const trf = trfRes.rows[0];
    if (!trf) {
      await connection.query("ROLLBACK");
      response.status(404).json({ code: "TRANSFER_NOT_FOUND", message: "Transfer not found." });
      return;
    }
    if (trf.status !== "REQUESTED") {
      await connection.query("ROLLBACK");
      response.status(409).json({ code: "INVALID_STATE", message: "Only requested transfers can be approved." });
      return;
    }

    await connection.query(
      `UPDATE transfer SET status = 'APPROVED', "approvedBy" = $1, "approvedAt" = NOW(), "updatedAt" = NOW() WHERE id = $2`,
      [actor.userId, transferId],
    );
    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1,$2,$3,'transfer:approve','transfer:approve','ALLOWED',$4::jsonb)`,
      [randomUUID(), actor.organizationId, actor.userId, JSON.stringify({ transferId, transferNumber: trf.transferNumber })],
    );
    await connection.query("COMMIT");
    response.json({ id: transferId, status: "APPROVED" });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

export async function dispatchTransfer(request: Request, response: Response) {
  const actor = request.auth;
  const transferId = request.params.transferId;
  if (!actor?.organizationId || typeof transferId !== "string") {
    response.status(400).json({ code: "INVALID_INPUT", message: "A valid transfer ID is required." });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");
    const trfRes = await connection.query<{
      id: string;
      transferNumber: string;
      fromWarehouseId: string;
      status: string;
    }>(
      `SELECT id, "transferNumber", "fromWarehouseId", status
       FROM transfer WHERE id = $1 AND "organizationId" = $2 FOR UPDATE`,
      [transferId, actor.organizationId],
    );
    const trf = trfRes.rows[0];
    if (!trf) {
      await connection.query("ROLLBACK");
      response.status(404).json({ code: "TRANSFER_NOT_FOUND", message: "Transfer not found." });
      return;
    }
    if (trf.status !== "APPROVED") {
      await connection.query("ROLLBACK");
      response.status(409).json({
        code: "TRANSFER_NOT_APPROVED",
        message: "Transfers must be approved before dispatch.",
      });
      return;
    }

    const itemsRes = await connection.query<{ id: string; productId: string; requestedQty: number }>(
      `SELECT id, "productId", "requestedQty" FROM transfer_item WHERE "transferId" = $1 FOR UPDATE`,
      [transferId],
    );

    for (const item of itemsRes.rows) {
      let needed = item.requestedQty;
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
        [actor.organizationId, trf.fromWarehouseId, item.productId],
      );

      for (const bal of balances.rows) {
        if (needed <= 0) break;
        const move = Math.min(needed, bal.availableQty);
        await connection.query(
          `UPDATE stock_balance
           SET "availableQty" = "availableQty" - $1,
               "inTransitQty" = "inTransitQty" + $1,
               "updatedAt" = NOW()
           WHERE id = $2`,
          [move, bal.id],
        );
        await connection.query(
          `INSERT INTO stock_ledger (
             id, "organizationId", "productId", "warehouseId", "batchId",
             "movementType", qty, "refType", "refId", reason, "userId"
           ) VALUES ($1,$2,$3,$4,$5,'TRANSFER_OUT',$6,'TRANSFER',$7,$8,$9)`,
          [
            randomUUID(),
            actor.organizationId,
            item.productId,
            trf.fromWarehouseId,
            bal.batchId,
            -move,
            transferId,
            `Dispatched transfer ${trf.transferNumber}`,
            actor.userId,
          ],
        );
        needed -= move;
      }

      if (needed > 0) {
        await connection.query("ROLLBACK");
        response.status(409).json({
          code: "INSUFFICIENT_STOCK",
          message: "Not enough eligible available stock in the source godown to dispatch this transfer.",
        });
        return;
      }

      await connection.query(
        `UPDATE transfer_item SET "dispatchedQty" = "requestedQty" WHERE id = $1`,
        [item.id],
      );
    }

    await connection.query(
      `UPDATE transfer SET status = 'IN_TRANSIT', "dispatchedAt" = NOW(), "updatedAt" = NOW() WHERE id = $1`,
      [transferId],
    );
    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1,$2,$3,'transfer:dispatch','transfer:dispatch','ALLOWED',$4::jsonb)`,
      [randomUUID(), actor.organizationId, actor.userId, JSON.stringify({ transferId, transferNumber: trf.transferNumber })],
    );

    await connection.query("COMMIT");
    response.json({ id: transferId, status: "IN_TRANSIT" });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

export async function receiveTransfer(request: Request, response: Response) {
  const actor = request.auth;
  const transferId = request.params.transferId;
  const rawItems = Array.isArray(request.body?.items) ? request.body.items : [];

  if (!actor?.organizationId || typeof transferId !== "string" || rawItems.length === 0) {
    response.status(400).json({ code: "INVALID_INPUT", message: "Provide transfer ID and received items." });
    return;
  }

  const connection = await getPool().connect();
  try {
    await connection.query("BEGIN");
    const trfRes = await connection.query<{
      id: string;
      transferNumber: string;
      fromWarehouseId: string;
      toWarehouseId: string;
      status: string;
    }>(
      `SELECT id, "transferNumber", "fromWarehouseId", "toWarehouseId", status
       FROM transfer WHERE id = $1 AND "organizationId" = $2 FOR UPDATE`,
      [transferId, actor.organizationId],
    );
    const trf = trfRes.rows[0];
    if (!trf) {
      await connection.query("ROLLBACK");
      response.status(404).json({ code: "TRANSFER_NOT_FOUND", message: "Transfer not found." });
      return;
    }
    if (trf.status !== "IN_TRANSIT" && trf.status !== "PARTIALLY_RECEIVED") {
      await connection.query("ROLLBACK");
      response.status(409).json({
        code: "INVALID_STATE",
        message: "Only in-transit transfers can be received.",
      });
      return;
    }

    const itemsRes = await connection.query<{
      id: string;
      productId: string;
      dispatchedQty: number;
      receivedQty: number;
    }>(
      `SELECT id, "productId", "dispatchedQty", "receivedQty"
       FROM transfer_item WHERE "transferId" = $1 FOR UPDATE`,
      [transferId],
    );
    const itemMap = new Map(itemsRes.rows.map((r) => [r.id, r]));

    for (const raw of rawItems) {
      const itemId = typeof raw?.transferItemId === "string" ? raw.transferItemId.trim() : "";
      const receiveNow = Number(raw?.receivedQty ?? 0);
      const discrepancyNote =
        typeof raw?.discrepancyNote === "string" && raw.discrepancyNote.trim()
          ? raw.discrepancyNote.trim()
          : null;

      const item = itemMap.get(itemId);
      if (!item || !Number.isInteger(receiveNow) || receiveNow < 0) {
        await connection.query("ROLLBACK");
        response.status(400).json({ code: "INVALID_INPUT", message: "Invalid transfer item or quantity." });
        return;
      }
      if (receiveNow === 0 && !discrepancyNote) continue;

      const remaining = item.dispatchedQty - item.receivedQty;
      if (receiveNow > remaining) {
        await connection.query("ROLLBACK");
        response.status(409).json({
          code: "OVER_RECEIPT",
          message: `Cannot receive ${receiveNow}; only ${remaining} unit(s) remain in transit.`,
        });
        return;
      }

      if (receiveNow > 0) {
        // Decrement inTransitQty from source warehouse
        let toClear = receiveNow;
        const transitBals = await connection.query<{ id: string; inTransitQty: number }>(
          `SELECT id, "inTransitQty" FROM stock_balance
           WHERE "organizationId" = $1 AND "warehouseId" = $2 AND "productId" = $3 AND "inTransitQty" > 0
           FOR UPDATE`,
          [actor.organizationId, trf.fromWarehouseId, item.productId],
        );
        for (const bal of transitBals.rows) {
          if (toClear <= 0) break;
          const clear = Math.min(toClear, bal.inTransitQty);
          await connection.query(
            `UPDATE stock_balance SET "inTransitQty" = "inTransitQty" - $1, "updatedAt" = NOW() WHERE id = $2`,
            [clear, bal.id],
          );
          toClear -= clear;
        }

        // Upsert availableQty in destination warehouse (batchId NULL bucket)
        const existingDest = await connection.query<{ id: string }>(
          `SELECT id FROM stock_balance
           WHERE "organizationId" = $1 AND "warehouseId" = $2 AND "productId" = $3 AND "batchId" IS NULL
           FOR UPDATE`,
          [actor.organizationId, trf.toWarehouseId, item.productId],
        );
        if (existingDest.rows[0]) {
          await connection.query(
            `UPDATE stock_balance SET "availableQty" = "availableQty" + $1, "updatedAt" = NOW() WHERE id = $2`,
            [receiveNow, existingDest.rows[0].id],
          );
        } else {
          await connection.query(
            `INSERT INTO stock_balance (
               id, "organizationId", "productId", "warehouseId", "batchId",
               "availableQty", "reservedQty", "damagedQty", "blockedQty", "inTransitQty", "expiredQty", "updatedAt"
             ) VALUES ($1,$2,$3,$4,NULL,$5,0,0,0,0,0,NOW())`,
            [randomUUID(), actor.organizationId, item.productId, trf.toWarehouseId, receiveNow],
          );
        }

        await connection.query(
          `INSERT INTO stock_ledger (
             id, "organizationId", "productId", "warehouseId",
             "movementType", qty, "refType", "refId", reason, "userId"
           ) VALUES ($1,$2,$3,$4,'TRANSFER_IN',$5,'TRANSFER',$6,$7,$8)`,
          [
            randomUUID(),
            actor.organizationId,
            item.productId,
            trf.toWarehouseId,
            receiveNow,
            transferId,
            discrepancyNote
              ? `Received transfer ${trf.transferNumber} — Note: ${discrepancyNote}`
              : `Received transfer ${trf.transferNumber}`,
            actor.userId,
          ],
        );
      }

      await connection.query(
        `UPDATE transfer_item
         SET "receivedQty" = "receivedQty" + $1,
             "discrepancyNote" = COALESCE($2, "discrepancyNote")
         WHERE id = $3`,
        [receiveNow, discrepancyNote, item.id],
      );
      item.receivedQty += receiveNow;
    }

    const allReceived = itemsRes.rows.every((i) => i.receivedQty >= i.dispatchedQty);
    const nextStatus = allReceived ? "RECEIVED" : "PARTIALLY_RECEIVED";

    await connection.query(
      `UPDATE transfer SET status = $1, "receivedAt" = NOW(), "updatedAt" = NOW() WHERE id = $2`,
      [nextStatus, transferId],
    );
    await connection.query(
      `INSERT INTO audit_log (id, "organizationId", "userId", action, "permissionKey", result, details)
       VALUES ($1,$2,$3,'transfer:receive','transfer:receive','ALLOWED',$4::jsonb)`,
      [randomUUID(), actor.organizationId, actor.userId, JSON.stringify({ transferId, transferNumber: trf.transferNumber, status: nextStatus })],
    );

    await connection.query("COMMIT");
    response.json({ id: transferId, status: nextStatus });
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}
