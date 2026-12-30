import type { Request, Response } from "express";
import { getPool } from "../config/db";
import { computeGrossProfit, round2 } from "../services/costing.service";
import { recordDenied } from "../services/audit";

export async function getFinanceSummary(request: Request, response: Response) {
  const organizationId = request.auth?.organizationId;
  if (!organizationId) {
    response.status(403).json({ code: "PERMISSION_DENIED", message: "A tenant user is required." });
    return;
  }

  // AUTHZ-05: profit/COGS/valuation are visible only to Owner and Finance Officer.
  if (
    request.auth?.role !== "OWNER" &&
    request.auth?.role !== "FINANCE_OFFICER"
  ) {
    await recordDenied(request, "finance:summary", "finance:read", {
      reason: "PROFIT_ROLE_RESTRICTED",
    });
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "Finance valuation and profit are restricted to Owner and Finance Officer.",
    });
    return;
  }

  // Per-product FIFO & WAC valuation
  const valuationRes = await getPool().query<{
    productId: string;
    name: string;
    sku: string;
    unit: string;
    availableQty: number;
    avgUnitCost: number;
    fifoValue: number;
    layerQty: number;
  }>(
    `SELECT p.id AS "productId", p.name, p.sku, p.unit,
            p."avgUnitCost"::float8 AS "avgUnitCost",
            COALESCE((SELECT SUM(sb."availableQty") FROM stock_balance sb
                      WHERE sb."organizationId" = $1 AND sb."productId" = p.id), 0)::int AS "availableQty",
            COALESCE((SELECT SUM(cl."remainingQty") FROM cost_layer cl
                      LEFT JOIN stock_batch b ON b.id = cl."batchId"
                      WHERE cl."organizationId" = $1 AND cl."productId" = p.id AND cl."remainingQty" > 0
                        AND (b.id IS NULL OR (b.status = 'AVAILABLE' AND (b."expiryDate" IS NULL OR b."expiryDate" >= CURRENT_DATE)))), 0)::int AS "layerQty",
            COALESCE((SELECT SUM(cl."remainingQty" * cl."unitCost") FROM cost_layer cl
                      LEFT JOIN stock_batch b ON b.id = cl."batchId"
                      WHERE cl."organizationId" = $1 AND cl."productId" = p.id AND cl."remainingQty" > 0
                        AND (b.id IS NULL OR (b.status = 'AVAILABLE' AND (b."expiryDate" IS NULL OR b."expiryDate" >= CURRENT_DATE)))), 0)::float8 AS "fifoValue"
     FROM product p
     WHERE p."organizationId" = $1
     ORDER BY p.name ASC`,
    [organizationId],
  );

  const products = valuationRes.rows.map((p) => {
    const fifoValue = round2(p.fifoValue);
    const wacValue = round2(p.availableQty * p.avgUnitCost);
    return {
      ...p,
      fifoValue,
      wacValue,
    };
  });

  const totalFifoValuation = round2(products.reduce((s, p) => s + p.fifoValue, 0));
  const totalWacValuation = round2(products.reduce((s, p) => s + p.wacValue, 0));

  // Sales Revenue, COGS & Gross Profit (from dispatched items)
  const profitRes = await getPool().query<{
    revenue: number;
    cogs: number;
    dispatchedOrders: number;
  }>(
    `SELECT
       COALESCE(SUM(CASE WHEN status IN ('PARTIALLY_DISPATCHED', 'DISPATCHED') THEN "totalAmount" ELSE 0 END), 0)::float8 AS revenue,
       COALESCE(SUM("totalCogs"), 0)::float8 AS cogs,
       COUNT(*) FILTER (WHERE status IN ('PARTIALLY_DISPATCHED', 'DISPATCHED'))::int AS "dispatchedOrders"
     FROM sales_order
     WHERE "organizationId" = $1`,
    [organizationId],
  );

  const revenue = round2(profitRes.rows[0]?.revenue ?? 0);
  const cogs = round2(profitRes.rows[0]?.cogs ?? 0);
  const grossProfit = computeGrossProfit(revenue, cogs);
  const marginPercent = revenue > 0 ? round2((grossProfit / revenue) * 100) : 0;

  // Supplier payables summary
  const payablesRes = await getPool().query<{
    totalOrdered: number;
    totalPaid: number;
  }>(
    `SELECT
       COALESCE((SELECT SUM("totalAmount") FROM purchase_order
                 WHERE "organizationId" = $1 AND status <> 'CANCELLED'), 0)::float8 AS "totalOrdered",
       COALESCE((SELECT SUM(amount) FROM supplier_payment
                 WHERE "organizationId" = $1), 0)::float8 AS "totalPaid"`,
    [organizationId],
  );

  const totalOrdered = round2(payablesRes.rows[0]?.totalOrdered ?? 0);
  const totalPaid = round2(payablesRes.rows[0]?.totalPaid ?? 0);
  const totalPayable = round2(Math.max(0, totalOrdered - totalPaid));

  response.json({
    currency: "BDT",
    valuation: {
      totalFifoValuation,
      totalWacValuation,
    },
    profitability: {
      revenue,
      cogs,
      grossProfit,
      marginPercent,
      dispatchedOrders: profitRes.rows[0]?.dispatchedOrders ?? 0,
    },
    payables: {
      totalOrdered,
      totalPaid,
      totalPayable,
    },
    products,
  });
}
