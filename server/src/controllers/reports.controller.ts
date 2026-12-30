import type { Request, Response } from "express";
import { getPool } from "../config/db";
import { round2 } from "../services/costing.service";
import {
  REPORT_CURRENCY,
  buildReportTotals,
  calculateLineFinancials,
  canViewReportFinancials,
  type ProductReportRow,
  type WarehouseReportRow,
} from "../services/reports.service";
import { resolveReportDateRange } from "../../../client/src/lib/report-range";

interface ProductStockRow {
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  avgUnitCost: number;
  availableQty: number;
  reservedQty: number;
  damagedQty: number;
  blockedQty: number;
  expiredQty: number;
  fifoValue: number;
}

interface WarehouseStockRow {
  warehouseId: string;
  warehouseName: string;
  code: string | null;
  availableQty: number;
  reservedQty: number;
  damagedQty: number;
  blockedQty: number;
  expiredQty: number;
  fifoValue: number;
  wacValue: number;
}

interface MovementRow {
  productId: string;
  warehouseId: string;
  receivedQty: number;
  dispatchedQty: number;
}

interface SalesMetricRow {
  productId: string;
  warehouseId: string;
  revenue: number;
  cogs: number;
}

interface ActivityMetrics {
  receivedQty: number;
  dispatchedQty: number;
  revenue: number;
  cogs: number;
}

function createMetrics(): ActivityMetrics {
  return { receivedQty: 0, dispatchedQty: 0, revenue: 0, cogs: 0 };
}

function getMetrics(map: Map<string, ActivityMetrics>, id: string) {
  let metrics = map.get(id);
  if (!metrics) {
    metrics = createMetrics();
    map.set(id, metrics);
  }
  return metrics;
}

function readQueryString(value: unknown) {
  return typeof value === "string" ? value : undefined;
}

export async function getReportsSummary(request: Request, response: Response) {
  const actor = request.auth;
  const organizationId = actor?.organizationId;
  if (!organizationId) {
    response.status(403).json({
      code: "PERMISSION_DENIED",
      message: "A tenant user is required.",
    });
    return;
  }

  const range = resolveReportDateRange(
    readQueryString(request.query.from),
    readQueryString(request.query.to),
  );
  if (!range) {
    response.status(400).json({
      code: "INVALID_INPUT",
      message: "Provide a valid report date range (YYYY-MM-DD, up to 365 days).",
    });
    return;
  }

  const pool = getPool();
  const canViewFinancials = canViewReportFinancials(actor.role);

  const productStockRes = await pool.query<ProductStockRow>(
    `SELECT p.id AS "productId", p.name AS "productName", p.sku, p.unit,
            p."avgUnitCost"::float8 AS "avgUnitCost",
            COALESCE((SELECT SUM(sb."availableQty") FROM stock_balance sb
                      WHERE sb."organizationId" = $1 AND sb."productId" = p.id), 0)::int AS "availableQty",
            COALESCE((SELECT SUM(sb."reservedQty") FROM stock_balance sb
                      WHERE sb."organizationId" = $1 AND sb."productId" = p.id), 0)::int AS "reservedQty",
            COALESCE((SELECT SUM(sb."damagedQty") FROM stock_balance sb
                      WHERE sb."organizationId" = $1 AND sb."productId" = p.id), 0)::int AS "damagedQty",
            COALESCE((SELECT SUM(sb."blockedQty") FROM stock_balance sb
                      WHERE sb."organizationId" = $1 AND sb."productId" = p.id), 0)::int AS "blockedQty",
            COALESCE((SELECT SUM(sb."expiredQty") FROM stock_balance sb
                      WHERE sb."organizationId" = $1 AND sb."productId" = p.id), 0)::int AS "expiredQty",
            COALESCE((SELECT SUM(cl."remainingQty" * cl."unitCost")
                      FROM cost_layer cl
                      LEFT JOIN stock_batch b ON b.id = cl."batchId"
                      WHERE cl."organizationId" = $1 AND cl."productId" = p.id AND cl."remainingQty" > 0
                        AND (b.id IS NULL OR (b.status = 'AVAILABLE' AND (b."expiryDate" IS NULL OR b."expiryDate" >= CURRENT_DATE)))), 0)::float8 AS "fifoValue"
     FROM product p
     WHERE p."organizationId" = $1
     ORDER BY p.name ASC`,
    [organizationId],
  );

  const warehouseStockRes = await pool.query<WarehouseStockRow>(
    `SELECT w.id AS "warehouseId", w.name AS "warehouseName", w.code,
            COALESCE((SELECT SUM(sb."availableQty") FROM stock_balance sb
                      WHERE sb."organizationId" = $1 AND sb."warehouseId" = w.id), 0)::int AS "availableQty",
            COALESCE((SELECT SUM(sb."reservedQty") FROM stock_balance sb
                      WHERE sb."organizationId" = $1 AND sb."warehouseId" = w.id), 0)::int AS "reservedQty",
            COALESCE((SELECT SUM(sb."damagedQty") FROM stock_balance sb
                      WHERE sb."organizationId" = $1 AND sb."warehouseId" = w.id), 0)::int AS "damagedQty",
            COALESCE((SELECT SUM(sb."blockedQty") FROM stock_balance sb
                      WHERE sb."organizationId" = $1 AND sb."warehouseId" = w.id), 0)::int AS "blockedQty",
            COALESCE((SELECT SUM(sb."expiredQty") FROM stock_balance sb
                      WHERE sb."organizationId" = $1 AND sb."warehouseId" = w.id), 0)::int AS "expiredQty",
            COALESCE((SELECT SUM(cl."remainingQty" * cl."unitCost")
                      FROM cost_layer cl
                      LEFT JOIN stock_batch b ON b.id = cl."batchId"
                      WHERE cl."organizationId" = $1 AND cl."warehouseId" = w.id AND cl."remainingQty" > 0
                        AND (b.id IS NULL OR (b.status = 'AVAILABLE' AND (b."expiryDate" IS NULL OR b."expiryDate" >= CURRENT_DATE)))), 0)::float8 AS "fifoValue",
            COALESCE((SELECT SUM(sb."availableQty" * p."avgUnitCost")
                      FROM stock_balance sb
                      JOIN product p ON p.id = sb."productId"
                      WHERE sb."organizationId" = $1 AND sb."warehouseId" = w.id), 0)::float8 AS "wacValue"
     FROM warehouse w
     WHERE w."organizationId" = $1
     ORDER BY w.name ASC`,
    [organizationId],
  );

  const movementRes = await pool.query<MovementRow>(
    `SELECT sl."productId", sl."warehouseId",
            COALESCE(SUM(sl.qty) FILTER (WHERE sl."movementType" = 'GRN_RECEIVE'), 0)::int AS "receivedQty",
            COALESCE(SUM(ABS(sl.qty)) FILTER (WHERE sl."movementType" = 'SALES_DISPATCH'), 0)::int AS "dispatchedQty"
     FROM stock_ledger sl
     WHERE sl."organizationId" = $1
       AND sl."movementType" IN ('GRN_RECEIVE', 'SALES_DISPATCH')
       AND sl."createdAt" >= $2::date
       AND sl."createdAt" < ($3::date + INTERVAL '1 day')
     GROUP BY sl."productId", sl."warehouseId"`,
    [organizationId, range.from, range.to],
  );

  const salesRes = await pool.query<SalesMetricRow>(
    `SELECT soi."productId", so."warehouseId",
            COALESCE(SUM(ROUND((soi."dispatchedQty" * soi."unitPrice")::numeric, 2)), 0)::float8 AS "revenue",
            COALESCE(SUM(soi."cogsAmount"), 0)::float8 AS "cogs"
     FROM sales_order_item soi
     JOIN sales_order so ON so.id = soi."salesOrderId"
     WHERE so."organizationId" = $1
       AND so.status IN ('PARTIALLY_DISPATCHED', 'DISPATCHED')
       AND so."updatedAt" >= $2::date
       AND so."updatedAt" < ($3::date + INTERVAL '1 day')
       AND soi."dispatchedQty" > 0
     GROUP BY soi."productId", so."warehouseId"`,
    [organizationId, range.from, range.to],
  );

  const productMetrics = new Map<string, ActivityMetrics>();
  const warehouseMetrics = new Map<string, ActivityMetrics>();
  const productIds = new Set(productStockRes.rows.map((row) => row.productId));
  const warehouseIds = new Set(warehouseStockRes.rows.map((row) => row.warehouseId));

  for (const row of movementRes.rows) {
    if (productIds.has(row.productId)) {
      const metrics = getMetrics(productMetrics, row.productId);
      metrics.receivedQty += row.receivedQty;
      metrics.dispatchedQty += row.dispatchedQty;
    }
    if (warehouseIds.has(row.warehouseId)) {
      const metrics = getMetrics(warehouseMetrics, row.warehouseId);
      metrics.receivedQty += row.receivedQty;
      metrics.dispatchedQty += row.dispatchedQty;
    }
  }

  for (const row of salesRes.rows) {
    if (productIds.has(row.productId)) {
      const metrics = getMetrics(productMetrics, row.productId);
      metrics.revenue += row.revenue;
      metrics.cogs += row.cogs;
    }
    if (warehouseIds.has(row.warehouseId)) {
      const metrics = getMetrics(warehouseMetrics, row.warehouseId);
      metrics.revenue += row.revenue;
      metrics.cogs += row.cogs;
    }
  }

  const products: ProductReportRow[] = productStockRes.rows.map((row) => {
    const metrics = productMetrics.get(row.productId) ?? createMetrics();
    const financials = calculateLineFinancials(metrics.revenue, metrics.cogs);
    return {
      productId: row.productId,
      productName: row.productName,
      sku: row.sku,
      unit: row.unit,
      availableQty: row.availableQty,
      reservedQty: row.reservedQty,
      damagedQty: row.damagedQty,
      blockedQty: row.blockedQty,
      expiredQty: row.expiredQty,
      receivedQty: metrics.receivedQty,
      dispatchedQty: metrics.dispatchedQty,
      fifoValue: canViewFinancials ? round2(row.fifoValue) : null,
      wacValue: canViewFinancials ? round2(row.availableQty * row.avgUnitCost) : null,
      revenue: canViewFinancials ? financials.revenue : null,
      cogs: canViewFinancials ? financials.cogs : null,
      grossProfit: canViewFinancials ? financials.grossProfit : null,
    };
  });

  const warehouses: WarehouseReportRow[] = warehouseStockRes.rows.map((row) => {
    const metrics = warehouseMetrics.get(row.warehouseId) ?? createMetrics();
    const financials = calculateLineFinancials(metrics.revenue, metrics.cogs);
    return {
      warehouseId: row.warehouseId,
      warehouseName: row.warehouseName,
      code: row.code,
      availableQty: row.availableQty,
      reservedQty: row.reservedQty,
      damagedQty: row.damagedQty,
      blockedQty: row.blockedQty,
      expiredQty: row.expiredQty,
      receivedQty: metrics.receivedQty,
      dispatchedQty: metrics.dispatchedQty,
      fifoValue: canViewFinancials ? round2(row.fifoValue) : null,
      wacValue: canViewFinancials ? round2(row.wacValue) : null,
      revenue: canViewFinancials ? financials.revenue : null,
      cogs: canViewFinancials ? financials.cogs : null,
      grossProfit: canViewFinancials ? financials.grossProfit : null,
    };
  });

  response.json({
    currency: REPORT_CURRENCY,
    range,
    generatedAt: new Date().toISOString(),
    canViewFinancials,
    totals: buildReportTotals(products, canViewFinancials),
    products,
    warehouses,
  });
}
