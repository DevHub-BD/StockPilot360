import { Prisma } from "../generated/prisma/client";
import {
  PurchaseStatus,
  SaleStatus,
  StockMovementType,
  StockTransferStatus,
} from "../generated/prisma/enums";
import { getPrismaClient } from "../lib/prisma";
import type {
  AuditLogQuery,
  FinancialReportQuery,
  InventoryReportQuery,
  PurchasesReportQuery,
  SalesReportQuery,
  TransfersReportQuery,
} from "../validators/reporting.validator";

const ZERO = new Prisma.Decimal(0);
type DecimalInput = string | number | Prisma.Decimal;

function resolveDateRange(
  range: { from?: string; to?: string },
  defaultDays: number,
): { from: string; to: string } {
  const to = range.to ? new Date(range.to) : new Date();
  const from = range.from
    ? new Date(range.from)
    : new Date(to.getTime() - defaultDays * 24 * 60 * 60 * 1000);
  return { from: from.toISOString(), to: to.toISOString() };
}

function prismaDateRange(range: { from?: string; to?: string }) {
  return {
    ...(range.from ? { gte: new Date(range.from) } : {}),
    ...(range.to ? { lte: new Date(range.to) } : {}),
  };
}

function sqlDateRange(
  column: '"created_at"' | '"fulfilled_at"' | '"received_at"' | '"r"."received_at"',
  range: { from?: string; to?: string },
): Prisma.Sql {
  const clauses: Prisma.Sql[] = [];
  if (range.from) clauses.push(Prisma.sql`${Prisma.raw(column)} >= ${new Date(range.from)}`);
  if (range.to) clauses.push(Prisma.sql`${Prisma.raw(column)} <= ${new Date(range.to)}`);
  return clauses.length ? Prisma.sql`AND ${Prisma.join(clauses, " AND ")}` : Prisma.empty;
}

interface InventoryRollup {
  recordCount: number;
  productsInStock: number;
  lowStockProducts: number;
  outOfStockProducts: number;
  onHandQuantity: string;
  reservedQuantity: string;
  availableQuantity: string;
  valuation: string;
}

async function inventoryRollup(organizationId: string): Promise<InventoryRollup> {
  const [result] = await getPrismaClient().$queryRaw<InventoryRollup[]>`
    SELECT
      COUNT(*)::int AS "recordCount",
      COUNT(DISTINCT i.product_id) FILTER (
        WHERE i.quantity - i.reserved_quantity > 0
      )::int AS "productsInStock",
      COUNT(DISTINCT i.product_id) FILTER (
        WHERE i.quantity - i.reserved_quantity > 0
          AND i.quantity - i.reserved_quantity <= p.reorder_level
      )::int AS "lowStockProducts",
      COUNT(DISTINCT i.product_id) FILTER (
        WHERE i.quantity - i.reserved_quantity <= 0
      )::int AS "outOfStockProducts",
      COALESCE(SUM(i.quantity), 0)::text AS "onHandQuantity",
      COALESCE(SUM(i.reserved_quantity), 0)::text AS "reservedQuantity",
      COALESCE(SUM(i.quantity - i.reserved_quantity), 0)::text AS "availableQuantity",
      COALESCE(SUM(i.quantity * p.cost_price), 0)::text AS "valuation"
    FROM inventory i
    INNER JOIN product p
      ON p.id = i.product_id
      AND p.organisation_id = i.organisation_id
    WHERE i.organisation_id = ${organizationId}
      AND p.status <> 'ARCHIVED'
  `;
  return result ?? {
    recordCount: 0,
    productsInStock: 0,
    lowStockProducts: 0,
    outOfStockProducts: 0,
    onHandQuantity: "0",
    reservedQuantity: "0",
    availableQuantity: "0",
    valuation: "0",
  };
}

export async function dashboard(organizationId: string) {
  const prisma = getPrismaClient();
  const [
    totalProducts,
    totalCategories,
    totalWarehouses,
    totalSuppliers,
    totalCustomers,
    inventory,
    totalSales,
    totalPurchases,
    pendingPurchaseOrders,
    pendingTransfers,
    recentSales,
    recentPurchases,
    recentTransfers,
    recentMovements,
  ] = await Promise.all([
    prisma.product.count({ where: { organizationId, status: { not: "ARCHIVED" } } }),
    prisma.category.count({ where: { organizationId, status: { not: "ARCHIVED" } } }),
    prisma.warehouse.count({ where: { organizationId, status: { not: "ARCHIVED" } } }),
    prisma.supplier.count({ where: { organizationId, status: { not: "ARCHIVED" } } }),
    prisma.customer.count({ where: { organizationId, status: { not: "ARCHIVED" } } }),
    inventoryRollup(organizationId),
    prisma.sale.count({ where: { organizationId } }),
    prisma.purchase.count({ where: { organizationId } }),
    prisma.purchase.count({
      where: {
        organizationId,
        status: {
          in: [
            PurchaseStatus.DRAFT,
            PurchaseStatus.CONFIRMED,
            PurchaseStatus.PARTIALLY_RECEIVED,
          ],
        },
      },
    }),
    prisma.stockTransfer.count({
      where: {
        organizationId,
        status: {
          in: [
            StockTransferStatus.DRAFT,
            StockTransferStatus.APPROVED,
            StockTransferStatus.DISPATCHED,
          ],
        },
      },
    }),
    prisma.sale.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        saleNumber: true,
        status: true,
        totalAmount: true,
        createdAt: true,
      },
    }),
    prisma.purchase.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        totalAmount: true,
        createdAt: true,
      },
    }),
    prisma.stockTransfer.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        transferNumber: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.stockMovement.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        type: true,
        quantity: true,
        referenceType: true,
        referenceId: true,
        createdAt: true,
      },
    }),
  ]);

  const recentTransactions = [
    ...recentSales.map((sale) => ({
      id: sale.id,
      type: "SALE" as const,
      reference: sale.saleNumber,
      status: sale.status,
      amount: sale.totalAmount.toFixed(2),
      createdAt: sale.createdAt,
    })),
    ...recentPurchases.map((purchase) => ({
      id: purchase.id,
      type: "PURCHASE" as const,
      reference: purchase.orderNumber,
      status: purchase.status,
      amount: purchase.totalAmount.toFixed(2),
      createdAt: purchase.createdAt,
    })),
    ...recentTransfers.map((transfer) => ({
      id: transfer.id,
      type: "TRANSFER" as const,
      reference: transfer.transferNumber,
      status: transfer.status,
      amount: null,
      createdAt: transfer.createdAt,
    })),
    ...recentMovements.map((movement) => ({
      id: movement.id,
      type: "STOCK_MOVEMENT" as const,
      reference: movement.referenceType ?? movement.referenceId ?? movement.type,
      status: movement.type,
      amount: null,
      quantity: movement.quantity.toFixed(3),
      createdAt: movement.createdAt,
    })),
  ].sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
    .slice(0, 10);

  return {
    totalProducts,
    totalCategories,
    totalWarehouses,
    totalSuppliers,
    totalCustomers,
    totalInventoryQuantity: inventory.onHandQuantity,
    totalInventoryValuation: inventory.valuation,
    lowStockProducts: inventory.lowStockProducts,
    outOfStockProducts: inventory.outOfStockProducts,
    totalSales,
    totalPurchases,
    pendingPurchaseOrders,
    pendingTransfers,
    recentTransactions,
  };
}

export async function salesReport(
  organizationId: string,
  query: SalesReportQuery,
) {
  const prisma = getPrismaClient();
  const range = resolveDateRange(
    query,
    query.period === "day" ? 30 : query.period === "week" ? 90 : 365,
  );
  const createdAt = prismaDateRange(range);
  const fulfilledAt = prismaDateRange(range);
  const [trends, byStatus, topProducts, customerGroups] = await Promise.all([
    prisma.$queryRaw<Array<{ bucket: string; orderCount: number; revenue: string }>>`
      SELECT
        date_trunc(${query.period}, fulfilled_at)::date::text AS bucket,
        COUNT(*)::int AS "orderCount",
        COALESCE(SUM(subtotal), 0)::text AS revenue
      FROM sale
      WHERE organisation_id = ${organizationId}
        AND status = 'FULFILLED'
        ${sqlDateRange('"fulfilled_at"', range)}
      GROUP BY 1
      ORDER BY 1
    `,
    prisma.sale.groupBy({
      by: ["status"],
      where: { organizationId, ...(Object.keys(createdAt).length ? { createdAt } : {}) },
      _count: { _all: true },
      _sum: { subtotal: true, totalAmount: true },
    }),
    prisma.saleItem.groupBy({
      by: ["productId"],
      where: {
        organizationId,
        sale: {
          is: {
            organizationId,
            status: SaleStatus.FULFILLED,
            ...(Object.keys(fulfilledAt).length ? { fulfilledAt } : {}),
          },
        },
      },
      _sum: { fulfilledQuantity: true },
      _count: { _all: true },
      orderBy: { _sum: { fulfilledQuantity: "desc" } },
      take: 10,
    }),
    prisma.sale.groupBy({
      by: ["customerId"],
      where: {
        organizationId,
        customerId: { not: null },
        status: SaleStatus.FULFILLED,
        ...(Object.keys(fulfilledAt).length ? { fulfilledAt } : {}),
      },
      _count: { _all: true },
      _sum: { subtotal: true },
      orderBy: { _sum: { subtotal: "desc" } },
      take: 10,
    }),
  ]);

  const productIds = topProducts.map((product) => product.productId);
  const customerIds = customerGroups.flatMap((group) =>
    group.customerId ? [group.customerId] : [],
  );
  const [products, customers] = await Promise.all([
    productIds.length
      ? prisma.product.findMany({
        where: { organizationId, id: { in: productIds } },
        select: { id: true, sku: true, name: true },
      })
      : [],
    customerIds.length
      ? prisma.customer.findMany({
        where: { organizationId, id: { in: customerIds } },
        select: { id: true, code: true, name: true },
      })
      : [],
  ]);
  const productById = new Map(products.map((product) => [product.id, product]));
  const customerById = new Map(customers.map((customer) => [customer.id, customer]));

  return {
    period: query.period,
    range,
    trends,
    byStatus: byStatus.map((row) => ({
      status: row.status,
      count: row._count._all,
      revenue: (row._sum.subtotal ?? ZERO).toFixed(2),
      totalIncludingTax: (row._sum.totalAmount ?? ZERO).toFixed(2),
    })),
    topSellingProducts: topProducts.map((row) => ({
      product: productById.get(row.productId) ?? null,
      fulfilledQuantity: (row._sum.fulfilledQuantity ?? ZERO).toFixed(3),
      lineCount: row._count._all,
    })),
    customerSales: customerGroups.map((row) => ({
      customer: row.customerId ? customerById.get(row.customerId) ?? null : null,
      fulfilledOrders: row._count._all,
      revenue: (row._sum.subtotal ?? ZERO).toFixed(2),
    })),
  };
}

export async function purchasesReport(
  organizationId: string,
  query: PurchasesReportQuery,
) {
  const prisma = getPrismaClient();
  const range = resolveDateRange(query, 365);
  const createdAt = prismaDateRange(range);
  const [trends, byStatus, supplierGroups, receivingStats] = await Promise.all([
    prisma.$queryRaw<Array<{ bucket: string; orderCount: number; orderedCost: string }>>`
      SELECT
        date_trunc('day', created_at)::date::text AS bucket,
        COUNT(*)::int AS "orderCount",
        COALESCE(SUM(total_amount), 0)::text AS "orderedCost"
      FROM purchase
      WHERE organisation_id = ${organizationId}
        AND status <> 'CANCELLED'
        ${sqlDateRange('"created_at"', range)}
      GROUP BY 1
      ORDER BY 1
    `,
    prisma.purchase.groupBy({
      by: ["status"],
      where: { organizationId, ...(Object.keys(createdAt).length ? { createdAt } : {}) },
      _count: { _all: true },
      _sum: { subtotal: true, totalAmount: true },
    }),
    prisma.purchase.groupBy({
      by: ["supplierId"],
      where: {
        organizationId,
        status: { not: PurchaseStatus.CANCELLED },
        ...(Object.keys(createdAt).length ? { createdAt } : {}),
      },
      _count: { _all: true },
      _sum: { totalAmount: true },
      orderBy: { _sum: { totalAmount: "desc" } },
      take: 10,
    }),
    prisma.$queryRaw<Array<{
      receiptCount: number;
      purchaseCount: number;
      receivedQuantity: string;
      receivedCost: string;
    }>>`
      SELECT
        COUNT(DISTINCT r.id)::int AS "receiptCount",
        COUNT(DISTINCT r.purchase_id)::int AS "purchaseCount",
        COALESCE(SUM(ri.quantity), 0)::text AS "receivedQuantity",
        COALESCE(SUM(ri.quantity * pi.unit_cost), 0)::text AS "receivedCost"
      FROM purchase_receipt r
      INNER JOIN purchase_receipt_item ri
        ON ri.organisation_id = r.organisation_id
        AND ri.purchase_id = r.purchase_id
        AND ri.receipt_id = r.id
      INNER JOIN purchase_item pi
        ON pi.organisation_id = ri.organisation_id
        AND pi.purchase_id = ri.purchase_id
        AND pi.id = ri.purchase_item_id
      WHERE r.organisation_id = ${organizationId}
        ${sqlDateRange('"r"."received_at"', range)}
    `,
  ]);
  const supplierIds = supplierGroups.map((group) => group.supplierId);
  const suppliers = supplierIds.length
    ? await prisma.supplier.findMany({
      where: { organizationId, id: { in: supplierIds } },
      select: { id: true, name: true },
    })
    : [];
  const supplierById = new Map(suppliers.map((supplier) => [supplier.id, supplier]));
  return {
    range,
    trends,
    byStatus: byStatus.map((row) => ({
      status: row.status,
      count: row._count._all,
      subtotal: (row._sum.subtotal ?? ZERO).toFixed(2),
      orderedTotal: (row._sum.totalAmount ?? ZERO).toFixed(2),
    })),
    supplierPurchases: supplierGroups.map((row) => ({
      supplier: supplierById.get(row.supplierId) ?? null,
      orderCount: row._count._all,
      orderedTotal: (row._sum.totalAmount ?? ZERO).toFixed(2),
    })),
    receiving: receivingStats[0] ?? {
      receiptCount: 0,
      purchaseCount: 0,
      receivedQuantity: "0",
      receivedCost: "0",
    },
  };
}

interface AlertRow {
  inventoryId: string;
  productId: string;
  sku: string;
  productName: string;
  categoryName: string | null;
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  onHandQuantity: string;
  reservedQuantity: string;
  availableQuantity: string;
  reorderLevel: string;
}

function inventoryAlertWhere(
  organizationId: string,
  query: InventoryReportQuery,
  kind: "low" | "out",
): Prisma.Sql {
  const clauses: Prisma.Sql[] = [
    Prisma.sql`i.organisation_id = ${organizationId}`,
    Prisma.sql`p.status <> 'ARCHIVED'`,
    kind === "low"
      ? Prisma.sql`i.quantity - i.reserved_quantity > 0 AND i.quantity - i.reserved_quantity <= p.reorder_level`
      : Prisma.sql`i.quantity - i.reserved_quantity <= 0`,
  ];
  if (query.warehouseId) {
    clauses.push(Prisma.sql`i.warehouse_id = ${query.warehouseId}`);
  }
  if (query.categoryId) {
    clauses.push(Prisma.sql`p.category_id = ${query.categoryId}`);
  }
  return Prisma.join(clauses, " AND ");
}

async function paginatedInventoryAlerts(
  organizationId: string,
  query: InventoryReportQuery,
  kind: "low" | "out",
) {
  const where = inventoryAlertWhere(organizationId, query, kind);
  const [items, countRows] = await Promise.all([
    getPrismaClient().$queryRaw<AlertRow[]>`
      SELECT
        i.id AS "inventoryId",
        p.id AS "productId",
        p.sku,
        p.name AS "productName",
        c.name AS "categoryName",
        w.id AS "warehouseId",
        w.code AS "warehouseCode",
        w.name AS "warehouseName",
        i.quantity::text AS "onHandQuantity",
        i.reserved_quantity::text AS "reservedQuantity",
        (i.quantity - i.reserved_quantity)::text AS "availableQuantity",
        p.reorder_level::text AS "reorderLevel"
      FROM inventory i
      INNER JOIN product p
        ON p.id = i.product_id AND p.organisation_id = i.organisation_id
      LEFT JOIN category c
        ON c.id = p.category_id AND c.organisation_id = p.organisation_id
      INNER JOIN warehouse w
        ON w.id = i.warehouse_id AND w.organisation_id = i.organisation_id
      WHERE ${where}
      ORDER BY (i.quantity - i.reserved_quantity) ASC, p.name ASC
      LIMIT ${query.pageSize}
      OFFSET ${(query.page - 1) * query.pageSize}
    `,
    getPrismaClient().$queryRaw<Array<{ total: number }>>`
      SELECT COUNT(*)::int AS total
      FROM inventory i
      INNER JOIN product p
        ON p.id = i.product_id AND p.organisation_id = i.organisation_id
      WHERE ${where}
    `,
  ]);
  const total = countRows[0]?.total ?? 0;
  return {
    items,
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      pages: Math.ceil(total / query.pageSize),
    },
  };
}

export async function inventoryReport(
  organizationId: string,
  query: InventoryReportQuery,
) {
  const prisma = getPrismaClient();
  const range = resolveDateRange(query, 365);
  const createdAt = prismaDateRange(range);
  const [
    rollup,
    warehouseGroups,
    movementGroups,
    adjustments,
    adjustmentTotal,
    lowStock,
    outOfStock,
  ] = await Promise.all([
    inventoryRollup(organizationId),
    prisma.inventory.groupBy({
      by: ["warehouseId"],
      where: { organizationId },
      _count: { _all: true },
      _sum: { quantity: true, reservedQuantity: true },
    }),
    prisma.stockMovement.groupBy({
      by: ["type"],
      where: {
        organizationId,
        ...(Object.keys(createdAt).length ? { createdAt } : {}),
      },
      _count: { _all: true },
      _sum: { quantity: true },
    }),
    prisma.stockMovement.findMany({
      where: {
        organizationId,
        type: StockMovementType.ADJUSTMENT,
        ...(Object.keys(createdAt).length ? { createdAt } : {}),
      },
      include: {
        product: { select: { id: true, sku: true, name: true } },
        warehouse: { select: { id: true, code: true, name: true } },
        performedBy: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.stockMovement.count({
      where: {
        organizationId,
        type: StockMovementType.ADJUSTMENT,
        ...(Object.keys(createdAt).length ? { createdAt } : {}),
      },
    }),
    paginatedInventoryAlerts(organizationId, query, "low"),
    paginatedInventoryAlerts(organizationId, query, "out"),
  ]);
  const warehouseIds = warehouseGroups.map((group) => group.warehouseId);
  const warehouses = warehouseIds.length
    ? await prisma.warehouse.findMany({
      where: { organizationId, id: { in: warehouseIds } },
      select: { id: true, code: true, name: true },
    })
    : [];
  const warehouseById = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse]));
  return {
    range,
    totals: rollup,
    warehouses: warehouseGroups.map((group) => ({
      warehouse: warehouseById.get(group.warehouseId) ?? null,
      inventoryRecords: group._count._all,
      onHandQuantity: (group._sum.quantity ?? ZERO).toFixed(3),
      reservedQuantity: (group._sum.reservedQuantity ?? ZERO).toFixed(3),
      availableQuantity: (group._sum.quantity ?? ZERO)
        .minus(group._sum.reservedQuantity ?? ZERO)
        .toFixed(3),
    })),
    lowStock,
    outOfStock,
    stockMovementsByType: movementGroups.map((group) => ({
      type: group.type,
      count: group._count._all,
      quantityDelta: (group._sum.quantity ?? ZERO).toFixed(3),
    })),
    adjustmentHistory: {
      items: adjustments,
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total: adjustmentTotal,
        pages: Math.ceil(adjustmentTotal / query.pageSize),
      },
    },
  };
}

export async function transfersReport(
  organizationId: string,
  query: TransfersReportQuery,
) {
  const prisma = getPrismaClient();
  const range = resolveDateRange(query, 365);
  const createdAt = prismaDateRange(range);
  const where: Prisma.StockTransferWhereInput = {
    organizationId,
    ...(Object.keys(createdAt).length ? { createdAt } : {}),
  };
  const [byStatus, outgoing, incoming] = await Promise.all([
    prisma.stockTransfer.groupBy({
      by: ["status"],
      where,
      _count: { _all: true },
    }),
    prisma.stockTransfer.groupBy({
      by: ["sourceWarehouseId"],
      where,
      _count: { _all: true },
    }),
    prisma.stockTransfer.groupBy({
      by: ["destinationWarehouseId"],
      where,
      _count: { _all: true },
    }),
  ]);
  const warehouseIds = [...new Set([
    ...outgoing.map((row) => row.sourceWarehouseId),
    ...incoming.map((row) => row.destinationWarehouseId),
  ])];
  const warehouses = warehouseIds.length
    ? await prisma.warehouse.findMany({
      where: { organizationId, id: { in: warehouseIds } },
      select: { id: true, code: true, name: true },
    })
    : [];
  const warehouseById = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse]));
  const statusCount = new Map(byStatus.map((row) => [row.status, row._count._all]));
  return {
    range,
    totalTransfers: byStatus.reduce((sum, row) => sum + row._count._all, 0),
    pendingTransfers:
      (statusCount.get(StockTransferStatus.DRAFT) ?? 0) +
      (statusCount.get(StockTransferStatus.APPROVED) ?? 0),
    dispatchedTransfers: statusCount.get(StockTransferStatus.DISPATCHED) ?? 0,
    completedTransfers: statusCount.get(StockTransferStatus.RECEIVED) ?? 0,
    byStatus: byStatus.map((row) => ({ status: row.status, count: row._count._all })),
    warehouses: warehouseIds.map((id) => ({
      warehouse: warehouseById.get(id) ?? null,
      outgoingTransfers: outgoing.find((row) => row.sourceWarehouseId === id)?._count._all ?? 0,
      incomingTransfers: incoming.find((row) => row.destinationWarehouseId === id)?._count._all ?? 0,
    })),
  };
}

export function financialTotals(
  salesRevenue: DecimalInput,
  receivedPurchaseCost: DecimalInput,
) {
  return {
    salesRevenue: decimalMoney(salesRevenue),
    receivedPurchaseCost: decimalMoney(receivedPurchaseCost),
    costOfGoodsSold: null,
    grossProfit: null,
    costOfGoodsSoldAvailable: false,
  };
}

function decimalMoney(value: DecimalInput): string {
  return new Prisma.Decimal(value.toString()).toFixed(2);
}

export async function financialReport(
  organizationId: string,
  query: FinancialReportQuery,
) {
  const range = resolveDateRange(query, 365);
  const [salesRows, purchaseRows] = await Promise.all([
    getPrismaClient().$queryRaw<Array<{ salesRevenue: string }>>`
      SELECT COALESCE(SUM(subtotal), 0)::text AS "salesRevenue"
      FROM sale
      WHERE organisation_id = ${organizationId}
        AND status = 'FULFILLED'
        ${sqlDateRange('"fulfilled_at"', range)}
    `,
    getPrismaClient().$queryRaw<Array<{ receivedPurchaseCost: string }>>`
      SELECT COALESCE(SUM(ri.quantity * pi.unit_cost), 0)::text AS "receivedPurchaseCost"
      FROM purchase_receipt r
      INNER JOIN purchase_receipt_item ri
        ON ri.organisation_id = r.organisation_id
        AND ri.purchase_id = r.purchase_id
        AND ri.receipt_id = r.id
      INNER JOIN purchase_item pi
        ON pi.organisation_id = ri.organisation_id
        AND pi.purchase_id = ri.purchase_id
        AND pi.id = ri.purchase_item_id
      WHERE r.organisation_id = ${organizationId}
        ${sqlDateRange('"r"."received_at"', range)}
    `,
  ]);
  return {
    range,
    ...financialTotals(
      salesRows[0]?.salesRevenue ?? "0",
      purchaseRows[0]?.receivedPurchaseCost ?? "0",
    ),
    assumptions: {
      salesRevenue: "Subtotal of fulfilled sales, excluding tax, grouped by fulfilledAt.",
      receivedPurchaseCost: "Received quantities multiplied by purchase-item unit cost, grouped by receipt date; excludes tax, freight and payments.",
      cogs: "Not derivable reliably: sale items have no cost snapshot or inventory cost-layer linkage.",
      grossProfit: "Not reported because cost of goods sold is unavailable.",
    },
  };
}

export async function listAuditLogs(
  organizationId: string,
  query: AuditLogQuery,
) {
  const where: Prisma.AuditLogWhereInput = { organizationId };
  if (query.action) where.action = { contains: query.action, mode: "insensitive" };
  if (query.userId) where.userId = query.userId;
  if (query.from || query.to) where.createdAt = prismaDateRange(query);
  const prisma = getPrismaClient();
  const [auditLogs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      select: {
        id: true,
        userId: true,
        action: true,
        permissionKey: true,
        result: true,
        createdAt: true,
        user: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.auditLog.count({ where }),
  ]);
  return {
    auditLogs,
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      pages: Math.ceil(total / query.pageSize),
    },
  };
}

export type CsvExportResource = "products" | "inventory" | "sales" | "purchases" | "transfers";

function csvCell(value: unknown): string {
  const rawText = value instanceof Date
    ? value.toISOString()
    : value === null || value === undefined
      ? ""
      : String(value);
  const text = /^[=+\-@\t\r]/.test(rawText) ? `'${rawText}` : rawText;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function csvRecord(values: readonly unknown[]): string {
  return `${values.map(csvCell).join(",")}\r\n`;
}

async function* idPages<T extends { id: string }>(
  load: (afterId?: string) => Promise<T[]>,
): AsyncGenerator<T> {
  let afterId: string | undefined;
  while (true) {
    const rows = await load(afterId);
    if (rows.length === 0) return;
    for (const row of rows) yield row;
    afterId = rows[rows.length - 1].id;
    if (rows.length < 500) return;
  }
}

export async function* exportCsv(
  organizationId: string,
  resource: CsvExportResource,
): AsyncGenerator<string> {
  const prisma = getPrismaClient();
  const headers: Record<CsvExportResource, string[]> = {
    products: ["sku", "name", "category", "cost_price", "selling_price", "reorder_level", "status", "created_at"],
    inventory: ["sku", "product", "warehouse_code", "warehouse", "on_hand", "reserved", "available", "cost_price", "valuation"],
    sales: ["sale_number", "status", "customer", "warehouse", "subtotal", "tax_amount", "total_amount", "created_at", "fulfilled_at"],
    purchases: ["order_number", "status", "supplier", "warehouse", "subtotal", "tax_amount", "total_amount", "created_at", "received_at"],
    transfers: ["transfer_number", "status", "source_warehouse", "destination_warehouse", "created_at", "dispatched_at", "received_at"],
  };
  yield csvRecord(headers[resource]);

  if (resource === "products") {
    for await (const row of idPages((afterId) => prisma.product.findMany({
      where: { organizationId, ...(afterId ? { id: { gt: afterId } } : {}) },
      orderBy: { id: "asc" },
      take: 500,
      select: {
        id: true,
        sku: true,
        name: true,
        costPrice: true,
        sellingPrice: true,
        reorderLevel: true,
        status: true,
        createdAt: true,
        category: { select: { name: true } },
      },
    }))) {
      yield csvRecord([
        row.sku, row.name, row.category?.name, row.costPrice, row.sellingPrice,
        row.reorderLevel, row.status, row.createdAt,
      ]);
    }
    return;
  }

  if (resource === "inventory") {
    for await (const row of idPages((afterId) => prisma.inventory.findMany({
      where: { organizationId, ...(afterId ? { id: { gt: afterId } } : {}) },
      orderBy: { id: "asc" },
      take: 500,
      include: {
        product: { select: { sku: true, name: true, costPrice: true } },
        warehouse: { select: { code: true, name: true } },
      },
    }))) {
      const available = row.quantity.minus(row.reservedQuantity);
      yield csvRecord([
        row.product.sku,
        row.product.name,
        row.warehouse.code,
        row.warehouse.name,
        row.quantity,
        row.reservedQuantity,
        available,
        row.product.costPrice,
        row.quantity.times(row.product.costPrice),
      ]);
    }
    return;
  }

  if (resource === "sales") {
    for await (const row of idPages((afterId) => prisma.sale.findMany({
      where: { organizationId, ...(afterId ? { id: { gt: afterId } } : {}) },
      orderBy: { id: "asc" },
      take: 500,
      include: {
        customer: { select: { name: true } },
        warehouse: { select: { name: true } },
      },
    }))) {
      yield csvRecord([
        row.saleNumber, row.status, row.customer?.name, row.warehouse.name,
        row.subtotal, row.taxAmount, row.totalAmount, row.createdAt, row.fulfilledAt,
      ]);
    }
    return;
  }

  if (resource === "purchases") {
    for await (const row of idPages((afterId) => prisma.purchase.findMany({
      where: { organizationId, ...(afterId ? { id: { gt: afterId } } : {}) },
      orderBy: { id: "asc" },
      take: 500,
      include: {
        supplier: { select: { name: true } },
        warehouse: { select: { name: true } },
      },
    }))) {
      yield csvRecord([
        row.orderNumber, row.status, row.supplier.name, row.warehouse.name,
        row.subtotal, row.taxAmount, row.totalAmount, row.createdAt, row.receivedAt,
      ]);
    }
    return;
  }

  for await (const row of idPages((afterId) => prisma.stockTransfer.findMany({
    where: { organizationId, ...(afterId ? { id: { gt: afterId } } : {}) },
    orderBy: { id: "asc" },
    take: 500,
    include: {
      sourceWarehouse: { select: { name: true } },
      destinationWarehouse: { select: { name: true } },
    },
  }))) {
    yield csvRecord([
      row.transferNumber,
      row.status,
      row.sourceWarehouse.name,
      row.destinationWarehouse.name,
      row.createdAt,
      row.dispatchedAt,
      row.receivedAt,
    ]);
  }
}
