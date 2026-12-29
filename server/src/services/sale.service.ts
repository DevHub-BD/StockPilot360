import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "../generated/prisma/client";
import { SaleStatus, StockMovementType } from "../generated/prisma/enums";
import { getPrismaClient } from "../lib/prisma";
import { ApiError } from "../utils/ApiError";
import { applyInventoryAdjustment } from "./inventory.service";
import { saleFulfillmentResultSchema } from "../validators/sale.validator";
import type {
  CreateSaleInput,
  SaleItemInput,
  SaleListQuery,
  UpdateSaleInput,
  UpdateSaleItemInput,
} from "../validators/sale.validator";

type SaleTransaction = Prisma.TransactionClient;
type DecimalInput = string | number | Prisma.Decimal;

function prismaCode(error: unknown, code: string): boolean {
  return error !== null && typeof error === "object" &&
    "code" in error && error.code === code;
}

function decimal(value: DecimalInput): Prisma.Decimal {
  return new Prisma.Decimal(value.toString());
}

function lineTotal(quantity: DecimalInput, unitPrice: DecimalInput): Prisma.Decimal {
  return decimal(quantity).times(decimal(unitPrice)).toDecimalPlaces(2);
}

function calculateTotals(
  items: Array<{ quantity: Prisma.Decimal; unitPrice: Prisma.Decimal }>,
  taxAmount: Prisma.Decimal,
) {
  const subtotal = items.reduce(
    (sum, item) => sum.plus(lineTotal(item.quantity, item.unitPrice)),
    new Prisma.Decimal(0),
  );
  return {
    subtotal,
    totalAmount: subtotal.plus(taxAmount).toDecimalPlaces(2),
  };
}

export type SaleAction = "CONFIRM" | "FULFILL" | "CANCEL";

const actionNames: Record<SaleAction, string> = {
  CONFIRM: "confirmed",
  FULFILL: "fulfilled",
  CANCEL: "cancelled",
};

export function saleStatusAfterAction(
  current: SaleStatus,
  action: SaleAction,
): SaleStatus {
  if (action === "CONFIRM" && current === SaleStatus.DRAFT) {
    return SaleStatus.CONFIRMED;
  }
  if (action === "FULFILL" && current === SaleStatus.CONFIRMED) {
    return SaleStatus.FULFILLED;
  }
  if (
    action === "CANCEL" &&
    (current === SaleStatus.DRAFT || current === SaleStatus.CONFIRMED)
  ) {
    return SaleStatus.CANCELLED;
  }
  throw new ApiError(409, `A sale in ${current} status cannot be ${actionNames[action]}.`);
}

export function fulfillmentRequestHash(saleId: string): string {
  return createHash("sha256")
    .update(JSON.stringify({ saleId, operation: "sale.fulfill" }))
    .digest("hex");
}

async function lockSale(
  transaction: SaleTransaction,
  organizationId: string,
  saleId: string,
): Promise<void> {
  await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${organizationId}:sale:${saleId}`}, 0))`;
}

async function assertWarehouseAndCustomer(
  transaction: SaleTransaction,
  organizationId: string,
  warehouseId: string,
  customerId?: string | null,
): Promise<void> {
  const warehouse = await transaction.warehouse.findFirst({
    where: { id: warehouseId, organizationId, status: "ACTIVE" },
    select: { id: true },
  });
  if (!warehouse) throw new ApiError(404, "Active warehouse not found in this organization.");

  if (customerId) {
    const customer = await transaction.customer.findFirst({
      where: { id: customerId, organizationId, status: "ACTIVE" },
      select: { id: true },
    });
    if (!customer) throw new ApiError(404, "Active customer not found in this organization.");
  }
}

async function assertProducts(
  transaction: SaleTransaction,
  organizationId: string,
  productIds: readonly string[],
): Promise<void> {
  const uniqueIds = [...new Set(productIds)];
  const products = await transaction.product.findMany({
    where: {
      organizationId,
      id: { in: uniqueIds },
      status: { not: "ARCHIVED" },
    },
    select: { id: true },
  });
  if (products.length !== uniqueIds.length) {
    throw new ApiError(404, "One or more products were not found in this organization.");
  }
}

const saleDetailInclude = {
  customer: { select: { id: true, name: true, code: true } },
  warehouse: { select: { id: true, code: true, name: true } },
  items: {
    include: { product: { select: { id: true, sku: true, name: true } } },
  },
} satisfies Prisma.SaleInclude;

function formatSale<T extends {
  subtotal: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  totalAmount: Prisma.Decimal;
  items: Array<{
    quantity: Prisma.Decimal;
    fulfilledQuantity: Prisma.Decimal;
    unitPrice: Prisma.Decimal;
    lineTotal: Prisma.Decimal;
  }>;
}>(sale: T) {
  return {
    ...sale,
    subtotal: sale.subtotal.toFixed(2),
    taxAmount: sale.taxAmount.toFixed(2),
    totalAmount: sale.totalAmount.toFixed(2),
    items: sale.items.map((item) => ({
      ...item,
      quantity: item.quantity.toFixed(3),
      fulfilledQuantity: item.fulfilledQuantity.toFixed(3),
      remainingQuantity: item.quantity.minus(item.fulfilledQuantity).toFixed(3),
      unitPrice: item.unitPrice.toFixed(2),
      lineTotal: item.lineTotal.toFixed(2),
    })),
  };
}

async function auditSale(
  transaction: SaleTransaction,
  organizationId: string,
  actorId: string,
  action: string,
  saleId: string,
  details: Prisma.InputJsonObject,
): Promise<void> {
  await transaction.auditLog.create({
    data: {
      organizationId,
      userId: actorId,
      action,
      permissionKey: action === "sale.create" ? "sales_order:create" : "sales_order:update",
      result: "SUCCESS",
      details: { saleId, ...details },
    },
  });
}

export async function createSale(
  organizationId: string,
  actorId: string,
  input: CreateSaleInput,
) {
  try {
    return await getPrismaClient().$transaction(async (transaction) => {
      await assertWarehouseAndCustomer(
        transaction,
        organizationId,
        input.warehouseId,
        input.customerId,
      );
      await assertProducts(
        transaction,
        organizationId,
        input.items.map((item) => item.productId),
      );
      const items = input.items.map((item) => ({
        quantity: decimal(item.quantity),
        unitPrice: decimal(item.unitPrice),
      }));
      const taxAmount = decimal(input.taxAmount ?? 0);
      const totals = calculateTotals(items, taxAmount);
      const sale = await transaction.sale.create({
        data: {
          id: randomUUID(),
          organizationId,
          customerId: input.customerId ?? null,
          warehouseId: input.warehouseId,
          saleNumber: input.saleNumber,
          taxAmount,
          subtotal: totals.subtotal,
          totalAmount: totals.totalAmount,
          items: {
            create: input.items.map((item) => ({
              id: randomUUID(),
              organizationId,
              productId: item.productId,
              quantity: decimal(item.quantity),
              unitPrice: decimal(item.unitPrice),
              lineTotal: lineTotal(item.quantity, item.unitPrice),
            })),
          },
        },
        include: saleDetailInclude,
      });
      await auditSale(transaction, organizationId, actorId, "sale.create", sale.id, {
        saleNumber: sale.saleNumber,
      });
      return formatSale(sale);
    });
  } catch (error) {
    if (prismaCode(error, "P2002")) {
      throw new ApiError(409, "A sale with this number already exists.");
    }
    throw error;
  }
}

export async function listSales(
  organizationId: string,
  query: SaleListQuery,
) {
  const where: Prisma.SaleWhereInput = { organizationId };
  if (query.status) where.status = query.status;
  if (query.customerId) where.customerId = query.customerId;
  if (query.warehouseId) where.warehouseId = query.warehouseId;
  if (query.from || query.to) {
    where.createdAt = {
      ...(query.from ? { gte: new Date(query.from) } : {}),
      ...(query.to ? { lte: new Date(query.to) } : {}),
    };
  }
  if (query.search) {
    where.OR = [
      { saleNumber: { contains: query.search, mode: "insensitive" } },
      { customer: { is: { name: { contains: query.search, mode: "insensitive" } } } },
    ];
  }
  const prisma = getPrismaClient();
  const [sales, total] = await Promise.all([
    prisma.sale.findMany({
      where,
      include: {
        customer: { select: { id: true, name: true, code: true } },
        warehouse: { select: { id: true, code: true, name: true } },
        _count: { select: { items: true } },
      },
      orderBy: { [query.sortBy]: query.sortOrder },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.sale.count({ where }),
  ]);
  return {
    sales,
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      pages: Math.ceil(total / query.pageSize),
    },
  };
}

export async function getSale(organizationId: string, saleId: string) {
  const sale = await getPrismaClient().sale.findFirst({
    where: { id: saleId, organizationId },
    include: saleDetailInclude,
  });
  return sale ? formatSale(sale) : null;
}

export async function getSalesSummary(organizationId: string) {
  const rows = await getPrismaClient().sale.groupBy({
    by: ["status"],
    where: { organizationId },
    _count: { _all: true },
    _sum: { totalAmount: true },
  });
  const byStatus = Object.fromEntries(
    rows.map((row) => [
      row.status,
      {
        count: row._count._all,
        totalAmount: (row._sum.totalAmount ?? new Prisma.Decimal(0)).toFixed(2),
      },
    ]),
  );
  return {
    totalOrders: rows.reduce((total, row) => total + row._count._all, 0),
    byStatus,
  };
}

async function findDraftSale(
  transaction: SaleTransaction,
  organizationId: string,
  saleId: string,
) {
  const sale = await transaction.sale.findFirst({
    where: { id: saleId, organizationId },
    include: { items: true },
  });
  if (!sale) throw new ApiError(404, "Sale not found.");
  if (sale.status !== SaleStatus.DRAFT) {
    throw new ApiError(409, "Only draft sales can be edited.");
  }
  return sale;
}

async function recalculateSale(
  transaction: SaleTransaction,
  organizationId: string,
  saleId: string,
  taxAmount?: Prisma.Decimal,
): Promise<void> {
  const [items, sale] = await Promise.all([
    transaction.saleItem.findMany({
      where: { organizationId, saleId },
      select: { quantity: true, unitPrice: true },
    }),
    transaction.sale.findFirst({
      where: { organizationId, id: saleId },
      select: { taxAmount: true },
    }),
  ]);
  if (!sale) throw new ApiError(404, "Sale not found.");
  const totals = calculateTotals(items, taxAmount ?? sale.taxAmount);
  await transaction.sale.update({
    where: { id: saleId, organizationId },
    data: {
      ...(taxAmount ? { taxAmount } : {}),
      subtotal: totals.subtotal,
      totalAmount: totals.totalAmount,
    },
  });
}

export async function updateSale(
  organizationId: string,
  actorId: string,
  saleId: string,
  input: UpdateSaleInput,
) {
  try {
    return await getPrismaClient().$transaction(async (transaction) => {
      await lockSale(transaction, organizationId, saleId);
      const current = await findDraftSale(transaction, organizationId, saleId);
      const customerId = input.customerId === undefined
        ? current.customerId
        : input.customerId;
      const warehouseId = input.warehouseId ?? current.warehouseId;
      if (input.customerId !== undefined || input.warehouseId !== undefined) {
        await assertWarehouseAndCustomer(
          transaction,
          organizationId,
          warehouseId,
          customerId,
        );
      }
      const taxAmount = input.taxAmount === undefined ? undefined : decimal(input.taxAmount);
      const totals = calculateTotals(current.items, taxAmount ?? current.taxAmount);
      const sale = await transaction.sale.update({
        where: { id: saleId, organizationId },
        data: {
          ...input,
          ...(taxAmount ? { taxAmount } : {}),
          subtotal: totals.subtotal,
          totalAmount: totals.totalAmount,
        },
        include: saleDetailInclude,
      });
      await auditSale(transaction, organizationId, actorId, "sale.update", saleId, {
        fields: Object.keys(input),
      });
      return formatSale(sale);
    });
  } catch (error) {
    if (prismaCode(error, "P2002")) {
      throw new ApiError(409, "A sale with this number already exists.");
    }
    throw error;
  }
}

export async function addSaleItem(
  organizationId: string,
  actorId: string,
  saleId: string,
  input: SaleItemInput,
) {
  try {
    return await getPrismaClient().$transaction(async (transaction) => {
      await lockSale(transaction, organizationId, saleId);
      const sale = await findDraftSale(transaction, organizationId, saleId);
      await assertProducts(transaction, organizationId, [input.productId]);
      await transaction.saleItem.create({
        data: {
          id: randomUUID(),
          organizationId,
          saleId,
          productId: input.productId,
          quantity: decimal(input.quantity),
          unitPrice: decimal(input.unitPrice),
          lineTotal: lineTotal(input.quantity, input.unitPrice),
        },
      });
      await recalculateSale(transaction, organizationId, saleId, sale.taxAmount);
      await auditSale(transaction, organizationId, actorId, "sale.item.add", saleId, {
        productId: input.productId,
      });
      const updated = await transaction.sale.findFirst({
        where: { id: saleId, organizationId },
        include: saleDetailInclude,
      });
      if (!updated) throw new ApiError(404, "Sale not found.");
      return formatSale(updated);
    });
  } catch (error) {
    if (prismaCode(error, "P2002")) {
      throw new ApiError(409, "Product already exists on this sale.");
    }
    throw error;
  }
}

export async function updateSaleItem(
  organizationId: string,
  actorId: string,
  saleId: string,
  itemId: string,
  input: UpdateSaleItemInput,
) {
  return getPrismaClient().$transaction(async (transaction) => {
    await lockSale(transaction, organizationId, saleId);
    const sale = await findDraftSale(transaction, organizationId, saleId);
    const item = sale.items.find((entry) => entry.id === itemId);
    if (!item) throw new ApiError(404, "Sale item not found.");
    const quantity = input.quantity ?? item.quantity;
    const unitPrice = input.unitPrice ?? item.unitPrice;
    await transaction.saleItem.update({
      where: { id: itemId, organizationId, saleId },
      data: {
        quantity: decimal(quantity),
        unitPrice: decimal(unitPrice),
        lineTotal: lineTotal(quantity, unitPrice),
      },
    });
    await recalculateSale(transaction, organizationId, saleId, sale.taxAmount);
    await auditSale(transaction, organizationId, actorId, "sale.item.update", saleId, {
      itemId,
      fields: Object.keys(input),
    });
    const updated = await transaction.sale.findFirst({
      where: { id: saleId, organizationId },
      include: saleDetailInclude,
    });
    if (!updated) throw new ApiError(404, "Sale not found.");
    return formatSale(updated);
  });
}

export async function removeSaleItem(
  organizationId: string,
  actorId: string,
  saleId: string,
  itemId: string,
): Promise<void> {
  await getPrismaClient().$transaction(async (transaction) => {
    await lockSale(transaction, organizationId, saleId);
    const sale = await findDraftSale(transaction, organizationId, saleId);
    if (!sale.items.some((entry) => entry.id === itemId)) {
      throw new ApiError(404, "Sale item not found.");
    }
    await transaction.saleItem.delete({
      where: { id: itemId, organizationId, saleId },
    });
    await recalculateSale(transaction, organizationId, saleId, sale.taxAmount);
    await auditSale(transaction, organizationId, actorId, "sale.item.remove", saleId, {
      itemId,
    });
  });
}

export async function confirmSale(
  organizationId: string,
  actorId: string,
  saleId: string,
) {
  return getPrismaClient().$transaction(async (transaction) => {
    await lockSale(transaction, organizationId, saleId);
    const sale = await transaction.sale.findFirst({
      where: { id: saleId, organizationId },
      include: { items: true },
    });
    if (!sale) throw new ApiError(404, "Sale not found.");
    const status = saleStatusAfterAction(sale.status, "CONFIRM");
    if (sale.items.length === 0) {
      throw new ApiError(409, "A sale must contain at least one item.");
    }
    await assertWarehouseAndCustomer(
      transaction,
      organizationId,
      sale.warehouseId,
      sale.customerId,
    );
    await assertProducts(
      transaction,
      organizationId,
      sale.items.map((item) => item.productId),
    );
    const confirmed = await transaction.sale.update({
      where: { id: saleId, organizationId },
      data: { status, confirmedAt: new Date() },
      include: saleDetailInclude,
    });
    await auditSale(transaction, organizationId, actorId, "sale.confirm", saleId, {});
    return formatSale(confirmed);
  });
}

export async function cancelSale(
  organizationId: string,
  actorId: string,
  saleId: string,
) {
  return getPrismaClient().$transaction(async (transaction) => {
    await lockSale(transaction, organizationId, saleId);
    const sale = await transaction.sale.findFirst({
      where: { id: saleId, organizationId },
    });
    if (!sale) throw new ApiError(404, "Sale not found.");
    const status = saleStatusAfterAction(sale.status, "CANCEL");
    const cancelled = await transaction.sale.update({
      where: { id: saleId, organizationId },
      data: { status, cancelledAt: new Date() },
      include: saleDetailInclude,
    });
    await auditSale(transaction, organizationId, actorId, "sale.cancel", saleId, {
      previousStatus: sale.status,
    });
    return formatSale(cancelled);
  });
}

export async function fulfillSale(
  organizationId: string,
  actorId: string,
  saleId: string,
  idempotencyKey: string,
) {
  const operation = "sale.fulfill";
  const requestHash = fulfillmentRequestHash(saleId);
  return getPrismaClient().$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${organizationId}:${operation}:${idempotencyKey}`}, 0))`;
    const previous = await transaction.idempotencyRecord.findUnique({
      where: {
        organizationId_operation_key: {
          organizationId,
          operation,
          key: idempotencyKey,
        },
      },
    });
    if (previous) {
      if (previous.requestHash !== requestHash) {
        throw new ApiError(409, "Idempotency key was already used with a different request.");
      }
      if (previous.status !== "COMPLETED" || !previous.response) {
        throw new ApiError(409, "A request with this idempotency key is not complete.");
      }
      const replay = saleFulfillmentResultSchema.safeParse(previous.response);
      if (!replay.success) throw new Error("Stored sale fulfillment response is invalid.");
      return replay.data;
    }

    await lockSale(transaction, organizationId, saleId);
    const sale = await transaction.sale.findFirst({
      where: { id: saleId, organizationId },
      include: { items: true },
    });
    if (!sale) throw new ApiError(404, "Sale not found.");
    const status = saleStatusAfterAction(sale.status, "FULFILL");
    if (sale.items.length === 0) {
      throw new ApiError(409, "A sale must contain at least one item.");
    }

    const movements: Array<{
      id: string;
      productId: string;
      quantity: string;
      quantityBefore: string;
      quantityAfter: string;
    }> = [];
    const items = [...sale.items].sort((left, right) =>
      left.productId.localeCompare(right.productId),
    );
    for (const item of items) {
      const adjustment = await applyInventoryAdjustment(transaction, {
        organizationId,
        productId: item.productId,
        warehouseId: sale.warehouseId,
        operation: "DECREASE",
        quantity: item.quantity,
        movementType: StockMovementType.SALE_FULFILMENT,
        referenceType: "SALE_FULFILMENT",
        referenceId: saleId,
        actorId,
      });
      await transaction.saleItem.update({
        where: { id: item.id, organizationId, saleId },
        data: { fulfilledQuantity: item.quantity },
      });
      movements.push({
        id: adjustment.movement.id,
        productId: item.productId,
        quantity: adjustment.movement.quantity.toFixed(3),
        quantityBefore: adjustment.movement.quantityBefore.toFixed(3),
        quantityAfter: adjustment.movement.quantityAfter.toFixed(3),
      });
    }

    const fulfilledAt = new Date();
    await transaction.sale.update({
      where: { id: saleId, organizationId },
      data: { status, fulfilledAt },
    });
    const result = {
      saleId,
      status,
      fulfilledAt: fulfilledAt.toISOString(),
      movements,
    };
    await transaction.idempotencyRecord.create({
      data: {
        id: randomUUID(),
        organizationId,
        operation,
        key: idempotencyKey,
        requestHash,
        entityType: "Sale",
        entityId: saleId,
        status: "COMPLETED",
        response: result,
      },
    });
    await auditSale(transaction, organizationId, actorId, "sale.fulfill", saleId, {
      movements,
    });
    return result;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}