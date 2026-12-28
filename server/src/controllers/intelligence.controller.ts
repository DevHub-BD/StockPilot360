import type { Request, Response } from "express";
import { getPool } from "../config/db";
import { computeReorderSuggestion } from "../services/costing.service";

export async function getIntelligenceSummary(request: Request, response: Response) {
  const organizationId = request.auth?.organizationId;
  if (!organizationId) {
    response.status(403).json({ code: "PERMISSION_DENIED", message: "A tenant user is required." });
    return;
  }

  const reorderRes = await getPool().query<{
    productId: string;
    name: string;
    sku: string;
    unit: string;
    minStock: number;
    maxStock: number;
    availableQty: number;
    reservedQty: number;
    pendingPoQty: number;
    buyPrice: number;
  }>(
    `SELECT p.id AS "productId", p.name, p.sku, p.unit,
            p."minStock", p."maxStock",
            p."buyPrice"::float8 AS "buyPrice",
            COALESCE((SELECT SUM(sb."availableQty") FROM stock_balance sb
                      WHERE sb."organizationId" = $1 AND sb."productId" = p.id), 0)::int AS "availableQty",
            COALESCE((SELECT SUM(sb."reservedQty") FROM stock_balance sb
                      WHERE sb."organizationId" = $1 AND sb."productId" = p.id), 0)::int AS "reservedQty",
            COALESCE((SELECT SUM(GREATEST(0, poi."orderedQty" - poi."receivedQty"))
                      FROM purchase_order_item poi
                      JOIN purchase_order po ON po.id = poi."purchaseOrderId"
                      WHERE po."organizationId" = $1
                        AND poi."productId" = p.id
                        AND po.status IN ('PENDING_APPROVAL', 'APPROVED', 'PARTIALLY_RECEIVED')), 0)::int AS "pendingPoQty"
     FROM product p
     WHERE p."organizationId" = $1 AND p.status = 'ACTIVE'
     ORDER BY p.name ASC`,
    [organizationId],
  );

  const lowStockAndReorder = reorderRes.rows
    .map((row) => {
      const reorderQty = computeReorderSuggestion(row.maxStock, row.availableQty, row.pendingPoQty);
      const isLowStock = row.availableQty <= row.minStock;
      return {
        ...row,
        reorderQty,
        isLowStock,
        estimatedCost: Math.round((reorderQty * row.buyPrice + Number.EPSILON) * 100) / 100,
      };
    })
    .filter((row) => row.isLowStock || row.reorderQty > 0);

  const expiryRes = await getPool().query(
    `SELECT b.id AS "batchId", b."batchNo", b."expiryDate", b.status,
            p.id AS "productId", p.name AS "productName", p.sku, p.unit,
            w.name AS "warehouseName",
            COALESCE(SUM(sb."availableQty"), 0)::int AS "availableQty",
            COALESCE(SUM(sb."expiredQty"), 0)::int AS "expiredQty"
     FROM stock_batch b
     JOIN product p ON p.id = b."productId" AND p."organizationId" = $1
     JOIN warehouse w ON w.id = b."warehouseId" AND w."organizationId" = $1
     LEFT JOIN stock_balance sb ON sb."batchId" = b.id AND sb."organizationId" = $1
     WHERE b."organizationId" = $1
       AND b."expiryDate" IS NOT NULL
       AND b."expiryDate" <= CURRENT_DATE + INTERVAL '30 days'
     GROUP BY b.id, p.id, w.name
     ORDER BY b."expiryDate" ASC`,
    [organizationId],
  );

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const expiryAlerts = expiryRes.rows.map((row) => {
    const exp = new Date(row.expiryDate);
    const daysRemaining = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return {
      ...row,
      daysRemaining,
      isExpired: daysRemaining < 0 || row.status === "EXPIRED",
    };
  });

  response.json({
    counts: {
      lowStockCount: lowStockAndReorder.filter((r) => r.isLowStock).length,
      reorderCount: lowStockAndReorder.filter((r) => r.reorderQty > 0).length,
      expiringSoonCount: expiryAlerts.filter((a) => !a.isExpired).length,
      expiredCount: expiryAlerts.filter((a) => a.isExpired).length,
    },
    reorderSuggestions: lowStockAndReorder,
    expiryAlerts,
  });
}
