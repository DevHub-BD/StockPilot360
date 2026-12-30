import type { Request, Response } from "express";
import { getPool } from "../config/db";
import { round2 } from "../services/costing.service";

export async function getDashboardSummary(request: Request, response: Response) {
  const actor = request.auth;
  if (!actor?.organizationId) {
    response.status(403).json({ code: "PERMISSION_DENIED", message: "A tenant user is required." });
    return;
  }

  const orgId = actor.organizationId;
  const isOwner = actor.role === "OWNER";
  const isFinance = actor.role === "FINANCE_OFFICER";
  const canSeeProfit = isOwner || isFinance; // Non-negotiable rule: profit/COGS visible ONLY to OW & FO
  const canReadFinance = actor.permissions.includes("finance:read");
  const canReadProducts = actor.permissions.includes("product:read");
  const canReadSales = actor.permissions.includes("sales_order:read");
  const canReadStock = actor.permissions.includes("stock:read");
  const canReadAudit = actor.permissions.includes("audit:read");
  const canReadUsers = actor.permissions.includes("user:read");
  const canReadPo = actor.permissions.includes("purchase_order:read");
  const canReadTransfers = actor.permissions.includes("transfer:read");

  const kpiRes = await getPool().query<{
    totalProducts: number;
    totalOrders: number;
    todayOrders: number;
    pendingOrders: number;
    backorderQty: number;
    reservedStock: number;
    dispatchedThisMonth: number;
    totalRevenue: number;
    totalCogs: number;
    lowStockItems: number;
    expiringSoonBatches: number;
    damagedOrQuarantineQty: number;
    warehouseCount: number;
    pendingTransfers: number;
    pendingPos: number;
    openPos: number;
    partialPos: number;
    pendingCounts: number;
    totalUsers: number;
    activeUsers: number;
    disabledUsers: number;
    fifoStockValue: number;
    wacStockValue: number;
    totalOrdered: number;
    totalPaid: number;
  }>(
    `SELECT
       (SELECT COUNT(*)::int FROM product WHERE "organizationId" = $1 AND status = 'ACTIVE') AS "totalProducts",
       (SELECT COUNT(*)::int FROM sales_order WHERE "organizationId" = $1 AND status <> 'CANCELLED') AS "totalOrders",
       (SELECT COUNT(*)::int FROM sales_order WHERE "organizationId" = $1 AND "createdAt"::date = CURRENT_DATE) AS "todayOrders",
       (SELECT COUNT(*)::int FROM sales_order WHERE "organizationId" = $1 AND status IN ('DRAFT', 'CONFIRMED', 'BACKORDERED', 'PARTIALLY_DISPATCHED')) AS "pendingOrders",
       (SELECT COALESCE(SUM(soi."backorderQty"), 0)::int FROM sales_order_item soi JOIN sales_order so ON so.id = soi."salesOrderId" WHERE so."organizationId" = $1 AND so.status <> 'CANCELLED') AS "backorderQty",
       (SELECT COALESCE(SUM("reservedQty"), 0)::int FROM stock_balance WHERE "organizationId" = $1) AS "reservedStock",
       (SELECT COUNT(*)::int FROM sales_order WHERE "organizationId" = $1 AND status IN ('PARTIALLY_DISPATCHED', 'DISPATCHED') AND date_trunc('month', "updatedAt") = date_trunc('month', CURRENT_DATE)) AS "dispatchedThisMonth",
       (SELECT COALESCE(SUM(CASE WHEN status IN ('PARTIALLY_DISPATCHED', 'DISPATCHED') THEN "totalAmount" ELSE 0 END), 0)::float8 FROM sales_order WHERE "organizationId" = $1) AS "totalRevenue",
       (SELECT COALESCE(SUM("totalCogs"), 0)::float8 FROM sales_order WHERE "organizationId" = $1) AS "totalCogs",
       (SELECT COUNT(*)::int FROM (
          SELECT p.id FROM product p
          LEFT JOIN stock_balance sb ON sb."productId" = p.id AND sb."organizationId" = $1
          WHERE p."organizationId" = $1 AND p.status = 'ACTIVE'
          GROUP BY p.id, p."minStock"
          HAVING COALESCE(SUM(sb."availableQty"), 0) <= p."minStock"
        ) ls) AS "lowStockItems",
       (SELECT COUNT(*)::int FROM stock_batch WHERE "organizationId" = $1 AND "expiryDate" IS NOT NULL AND "expiryDate" <= CURRENT_DATE + INTERVAL '30 days') AS "expiringSoonBatches",
       (SELECT COALESCE(SUM("damagedQty" + "blockedQty" + "expiredQty"), 0)::int FROM stock_balance WHERE "organizationId" = $1) AS "damagedOrQuarantineQty",
       (SELECT COUNT(*)::int FROM warehouse WHERE "organizationId" = $1 AND status = 'ACTIVE') AS "warehouseCount",
       (SELECT COUNT(*)::int FROM transfer WHERE "organizationId" = $1 AND status IN ('REQUESTED', 'APPROVED', 'IN_TRANSIT', 'PARTIALLY_RECEIVED')) AS "pendingTransfers",
       (SELECT COUNT(*)::int FROM purchase_order WHERE "organizationId" = $1 AND status IN ('DRAFT', 'PENDING_APPROVAL')) AS "pendingPos",
       (SELECT COUNT(*)::int FROM purchase_order WHERE "organizationId" = $1 AND status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED')) AS "openPos",
       (SELECT COUNT(*)::int FROM purchase_order WHERE "organizationId" = $1 AND status = 'PARTIALLY_RECEIVED') AS "partialPos",
       (SELECT COUNT(*)::int FROM stock_count WHERE "organizationId" = $1 AND status IN ('DRAFT', 'SUBMITTED')) AS "pendingCounts",
       (SELECT COUNT(*)::int FROM "user" WHERE "organizationId" = $1) AS "totalUsers",
       (SELECT COUNT(*)::int FROM "user" WHERE "organizationId" = $1 AND status = 'ACTIVE') AS "activeUsers",
       (SELECT COUNT(*)::int FROM "user" WHERE "organizationId" = $1 AND status = 'DISABLED') AS "disabledUsers",
       (SELECT COALESCE(SUM(cl."remainingQty" * cl."unitCost"), 0)::float8
        FROM cost_layer cl LEFT JOIN stock_batch b ON b.id = cl."batchId"
        WHERE cl."organizationId" = $1 AND cl."remainingQty" > 0
          AND (b.id IS NULL OR (b.status = 'AVAILABLE' AND (b."expiryDate" IS NULL OR b."expiryDate" >= CURRENT_DATE)))) AS "fifoStockValue",
       (SELECT COALESCE(SUM(sb."availableQty" * p."avgUnitCost"), 0)::float8
        FROM stock_balance sb JOIN product p ON p.id = sb."productId"
        WHERE sb."organizationId" = $1) AS "wacStockValue",
       (SELECT COALESCE(SUM("totalAmount"), 0)::float8 FROM purchase_order WHERE "organizationId" = $1 AND status <> 'CANCELLED') AS "totalOrdered",
       (SELECT COALESCE(SUM(amount), 0)::float8 FROM supplier_payment WHERE "organizationId" = $1) AS "totalPaid"`,
    [orgId],
  );

  const organizationRes = await getPool().query<{
    plan: string;
    trialEndsAt: Date | null;
  }>(
    `SELECT plan, "trialEndsAt" FROM organization WHERE id = $1`,
    [orgId],
  );
  const organization = organizationRes.rows[0];
  const trialEndsAt = organization?.trialEndsAt
    ? new Date(organization.trialEndsAt)
    : null;
  const trialExpired =
    organization?.plan === "TRIAL" &&
    trialEndsAt !== null &&
    trialEndsAt.getTime() < Date.now();
  const trialDaysLeft =
    organization?.plan === "TRIAL" && trialEndsAt !== null
      ? Math.max(
          0,
          Math.ceil((trialEndsAt.getTime() - Date.now()) / (24 * 60 * 60 * 1000)),
        )
      : null;
  const subscription =
    actor.role === "OWNER" || actor.role === "ORG_ADMIN"
      ? {
          plan: organization?.plan ?? "TRIAL",
          trialEndsAt: trialEndsAt ? trialEndsAt.toISOString() : null,
          trialDaysLeft,
          trialExpired,
        }
      : null;

  const raw = kpiRes.rows[0]!;
  const revenue = round2(raw.totalRevenue);
  const cogs = round2(raw.totalCogs);
  const grossProfit = round2(revenue - cogs);
  const marginPercent = revenue > 0 ? round2((grossProfit / revenue) * 100) : 0;
  const outstandingPayable = round2(Math.max(0, raw.totalOrdered - raw.totalPaid));

  // Warehouse stock summary (for Owner & Warehouse Manager)
  let warehouseStock: Array<{ name: string; availableQty: number; reservedQty: number }> = [];
  if (canReadStock) {
    const whRes = await getPool().query<{ name: string; availableQty: number; reservedQty: number }>(
      `SELECT w.name,
              COALESCE(SUM(sb."availableQty"), 0)::int AS "availableQty",
              COALESCE(SUM(sb."reservedQty"), 0)::int AS "reservedQty"
       FROM warehouse w
       LEFT JOIN stock_balance sb ON sb."warehouseId" = w.id AND sb."organizationId" = $1
       WHERE w."organizationId" = $1
       GROUP BY w.id, w.name
       ORDER BY w.name ASC`,
      [orgId],
    );
    warehouseStock = whRes.rows;
  }

  let activities: Array<{
    id: string;
    title: string;
    description: string;
    status: string;
    createdAt: string;
  }> = [];

  if (canReadStock && actor.role !== "ORG_ADMIN") {
    const ledgerRes = await getPool().query<{
      id: string;
      movementType: string;
      productName: string;
      warehouseName: string;
      qty: number;
      reason: string | null;
      createdAt: string;
    }>(
      `SELECT sl.id, sl."movementType", p.name AS "productName", w.name AS "warehouseName",
              sl.qty, sl.reason, sl."createdAt"
       FROM stock_ledger sl
       JOIN product p ON p.id = sl."productId"
       JOIN warehouse w ON w.id = sl."warehouseId"
       WHERE sl."organizationId" = $1
       ORDER BY sl."createdAt" DESC
       LIMIT 6`,
      [orgId],
    );
    activities = ledgerRes.rows.map((r) => ({
      id: `ledger-${r.id}`,
      title: `${r.movementType.replaceAll("_", " ")} — ${r.productName}`,
      description: `${r.warehouseName} · Qty ${r.qty}${r.reason ? ` · ${r.reason}` : ""}`,
      status: r.movementType,
      createdAt: r.createdAt,
    }));
  } else if (canReadAudit) {
    const auditRes = await getPool().query<{
      id: string;
      action: string;
      result: string;
      actorName: string;
      createdAt: string;
    }>(
      `SELECT a.id, a.action, a.result, u.name AS "actorName", a."createdAt"
       FROM audit_log a
       JOIN "user" u ON u.id = a."userId"
       WHERE a."organizationId" = $1
       ORDER BY a."createdAt" DESC
       LIMIT 6`,
      [orgId],
    );
    activities = auditRes.rows.map((r) => ({
      id: `audit-${r.id}`,
      title: r.action,
      description: `Performed by ${r.actorName}`,
      status: r.result,
      createdAt: r.createdAt,
    }));
  }

  response.json({
    role: actor.role,
    currency: "BDT",
    subscription,
    kpis: {
      totalProducts: canReadProducts ? raw.totalProducts : null,
      totalOrders: canReadSales ? raw.totalOrders : null,
      todayOrders: canReadSales ? raw.todayOrders : null,
      pendingOrders: canReadSales ? raw.pendingOrders : null,
      backorderQty: canReadSales ? raw.backorderQty : null,
      reservedStock: canReadStock ? raw.reservedStock : null,
      dispatchedThisMonth: canReadSales ? raw.dispatchedThisMonth : null,
      totalRevenue: canSeeProfit && canReadFinance ? revenue : null,
      totalCogs: canSeeProfit && canReadFinance ? cogs : null,
      grossProfit: canSeeProfit && canReadFinance ? grossProfit : null,
      marginPercent: canSeeProfit && canReadFinance ? marginPercent : null,
      fifoStockValue: canSeeProfit && canReadFinance ? round2(raw.fifoStockValue) : null,
      wacStockValue: canSeeProfit && canReadFinance ? round2(raw.wacStockValue) : null,
      lowStockItems: canReadStock ? raw.lowStockItems : null,
      expiringSoonBatches: canReadStock ? raw.expiringSoonBatches : null,
      damagedOrQuarantineQty: canReadStock ? raw.damagedOrQuarantineQty : null,
      warehouseCount: raw.warehouseCount,
      pendingTransfers: canReadTransfers ? raw.pendingTransfers : null,
      pendingPos: canReadPo ? raw.pendingPos : null,
      openPos: canReadPo ? raw.openPos : null,
      partialPos: canReadPo ? raw.partialPos : null,
      pendingCounts: canReadStock ? raw.pendingCounts : null,
      outstandingPayable: canReadPo || (canSeeProfit && canReadFinance) ? outstandingPayable : null,
      totalPaid: canSeeProfit && canReadFinance ? round2(raw.totalPaid) : null,
      totalUsers: canReadUsers ? raw.totalUsers : null,
      activeUsers: canReadUsers ? raw.activeUsers : null,
      disabledUsers: canReadUsers ? raw.disabledUsers : null,
    },
    pendingApprovals: isOwner
      ? {
          purchaseOrders: raw.pendingPos,
          transfers: raw.pendingTransfers,
          stockCounts: raw.pendingCounts,
        }
      : null,
    warehouseStock,
    activities,
  });
}
