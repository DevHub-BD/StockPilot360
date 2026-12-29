import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "../generated/prisma/client";
import { PurchaseStatus, StockMovementType } from "../generated/prisma/enums";
import { getPrismaClient } from "../lib/prisma";
import { ApiError } from "../utils/ApiError";
import { applyInventoryAdjustment } from "./inventory.service";
import { purchaseReceiptResultSchema } from "../validators/purchase.validator";
import type {
  CreatePurchaseInput,
  PurchaseItemInput,
  PurchaseListQuery,
  ReceivePurchaseInput,
  UpdatePurchaseInput,
  UpdatePurchaseItemInput,
} from "../validators/purchase.validator";

type PurchaseTransaction = Prisma.TransactionClient;

function prismaCode(error: unknown, code: string): boolean {
  return error !== null && typeof error === "object" &&
    "code" in error && error.code === code;
}

function decimal(value: string | number | Prisma.Decimal): Prisma.Decimal {
  return new Prisma.Decimal(value.toString());
}

function lineTotal(
  quantity: string | number | Prisma.Decimal,
  unitCost: string | number | Prisma.Decimal,
) {
  return decimal(quantity).times(decimal(unitCost)).toDecimalPlaces(2);
}

function computeTotals(
  items: Array<{ quantity: Prisma.Decimal; unitCost: Prisma.Decimal }>,
  taxAmount: Prisma.Decimal,
) {
  const subtotal = items.reduce(
    (sum, item) => sum.plus(lineTotal(item.quantity, item.unitCost)),
    new Prisma.Decimal(0),
  );
  return {
    subtotal,
    totalAmount: subtotal.plus(taxAmount).toDecimalPlaces(2),
  };
}

export interface ReceiptItemState {
  id: string;
  productId: string;
  quantity: Prisma.Decimal | string | number;
  receivedQuantity: Prisma.Decimal | string | number;
}

export interface ReceiptQuantity {
  purchaseItemId: string;
  quantity: Prisma.Decimal | string | number;
}

export function validateReceiptQuantities(
  purchaseItems: readonly ReceiptItemState[],
  requestedItems: readonly ReceiptQuantity[],
): Map<string, Prisma.Decimal> {
  const purchaseItemById = new Map(purchaseItems.map((item) => [item.id, item]));
  const quantities = new Map<string, Prisma.Decimal>();

  for (const requested of requestedItems) {
    const item = purchaseItemById.get(requested.purchaseItemId);
    if (!item) {
      throw new ApiError(400, "Receipt contains an item not belonging to this purchase.");
    }
    const quantity = decimal(requested.quantity);
    if (quantity.lessThanOrEqualTo(0)) {
      throw new ApiError(400, "Receipt quantities must be positive.");
    }
    const remaining = decimal(item.quantity).minus(item.receivedQuantity);
    if (quantity.greaterThan(remaining)) {
      throw new ApiError(409, "Receipt quantity exceeds the remaining ordered quantity.");
    }
    quantities.set(item.id, quantity);
  }

  return quantities;
}

export function statusAfterReceipt(
  purchaseItems: readonly ReceiptItemState[],
  receivedNow: ReadonlyMap<string, Prisma.Decimal>,
): PurchaseStatus {
  const complete = purchaseItems.every((item) =>
    decimal(item.receivedQuantity)
      .plus(receivedNow.get(item.id) ?? new Prisma.Decimal(0))
      .greaterThanOrEqualTo(item.quantity),
  );
  return complete ? PurchaseStatus.RECEIVED : PurchaseStatus.PARTIALLY_RECEIVED;
}

function receiptRequestHash(
  purchaseId: string,
  input: ReceivePurchaseInput,
): string {
  const items = input.items
    ? [...input.items]
      .map(({ purchaseItemId, quantity }) => ({
        purchaseItemId,
        quantity: String(quantity),
      }))
      .sort((left, right) => left.purchaseItemId.localeCompare(right.purchaseItemId))
    : null;
  return createHash("sha256")
    .update(JSON.stringify({ purchaseId, items }))
    .digest("hex");
}

async function lockPurchase(
  transaction: PurchaseTransaction,
  organizationId: string,
  purchaseId: string,
): Promise<void> {
  await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${organizationId}:purchase:${purchaseId}`}, 0))`;
}

async function assertSupplierAndWarehouse(
  transaction: PurchaseTransaction,
  organizationId: string,
  supplierId: string,
  warehouseId: string,
): Promise<void> {
  const [supplier, warehouse] = await Promise.all([
    transaction.supplier.findFirst({
      where: { id: supplierId, organizationId, status: "ACTIVE" },
      select: { id: true },
    }),
    transaction.warehouse.findFirst({
      where: { id: warehouseId, organizationId, status: "ACTIVE" },
      select: { id: true },
    }),
  ]);
  if (!supplier) throw new ApiError(404, "Active supplier not found in this organization.");
  if (!warehouse) throw new ApiError(404, "Active warehouse not found in this organization.");
}

async function assertProducts(
  transaction: PurchaseTransaction,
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

const purchaseDetailInclude = {
  supplier: { select: { id: true, name: true } },
  warehouse: { select: { id: true, code: true, name: true } },
  items: {
    include: { product: { select: { id: true, sku: true, name: true } } },
  },
  _count: { select: { receipts: true } },
} satisfies Prisma.PurchaseInclude;

function formatPurchase<T extends {
  items: Array<{
    quantity: Prisma.Decimal;
    receivedQuantity: Prisma.Decimal;
  }>;
}>(purchase: T) {
  return {
    ...purchase,
    items: purchase.items.map((item) => ({
      ...item,
      remainingQuantity: decimal(item.quantity).minus(item.receivedQuantity).toFixed(3),
    })),
  };
}

export async function createPurchase(
  organizationId: string,
  actorId: string,
  input: CreatePurchaseInput,
) {
  try {
    return await getPrismaClient().$transaction(async (transaction) => {
      await assertSupplierAndWarehouse(
        transaction,
        organizationId,
        input.supplierId,
        input.warehouseId,
      );
      await assertProducts(
        transaction,
        organizationId,
        input.items.map((item) => item.productId),
      );
      const items = input.items.map((item) => ({
        quantity: decimal(item.quantity),
        unitCost: decimal(item.unitCost),
      }));
      const taxAmount = decimal(input.taxAmount ?? 0);
      const totals = computeTotals(items, taxAmount);
      const purchaseId = randomUUID();
      const purchase = await transaction.purchase.create({
        data: {
          id: purchaseId,
          organizationId,
          supplierId: input.supplierId,
          warehouseId: input.warehouseId,
          orderNumber: input.orderNumber,
          taxAmount,
          subtotal: totals.subtotal,
          totalAmount: totals.totalAmount,
          items: {
            create: input.items.map((item) => ({
              id: randomUUID(),
              organizationId,
              productId: item.productId,
              quantity: decimal(item.quantity),
              unitCost: decimal(item.unitCost),
              lineTotal: lineTotal(item.quantity, item.unitCost),
            })),
          },
        },
        include: purchaseDetailInclude,
      });
      await transaction.auditLog.create({
        data: {
          organizationId,
          userId: actorId,
          action: "purchase.create",
          permissionKey: "purchase_order:create",
          result: "SUCCESS",
          details: { purchaseId, orderNumber: purchase.orderNumber },
        },
      });
      return formatPurchase(purchase);
    });
  } catch (error) {
    if (prismaCode(error, "P2002")) {
      throw new ApiError(409, "A purchase with this order number already exists.");
    }
    throw error;
  }
}

export async function listPurchases(
  organizationId: string,
  query: PurchaseListQuery,
) {
  const where: Prisma.PurchaseWhereInput = { organizationId };
  if (query.status) where.status = query.status;
  if (query.supplierId) where.supplierId = query.supplierId;
  if (query.from || query.to) {
    where.createdAt = {
      ...(query.from ? { gte: new Date(query.from) } : {}),
      ...(query.to ? { lte: new Date(query.to) } : {}),
    };
  }
  if (query.search) {
    where.OR = [
      { orderNumber: { contains: query.search, mode: "insensitive" } },
      { supplier: { is: { name: { contains: query.search, mode: "insensitive" } } } },
    ];
  }
  const prisma = getPrismaClient();
  const [purchases, total] = await Promise.all([
    prisma.purchase.findMany({
      where,
      include: {
        supplier: { select: { id: true, name: true } },
        warehouse: { select: { id: true, code: true, name: true } },
        _count: { select: { items: true, receipts: true } },
      },
      orderBy: { [query.sortBy]: query.sortOrder },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.purchase.count({ where }),
  ]);
  return {
    purchases,
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      pages: Math.ceil(total / query.pageSize),
    },
  };
}

export async function getPurchase(organizationId: string, purchaseId: string) {
  const purchase = await getPrismaClient().purchase.findFirst({
    where: { id: purchaseId, organizationId },
    include: purchaseDetailInclude,
  });
  return purchase ? formatPurchase(purchase) : null;
}

async function findPurchaseForUpdate(
  transaction: PurchaseTransaction,
  organizationId: string,
  purchaseId: string,
) {
  const purchase = await transaction.purchase.findFirst({
    where: { id: purchaseId, organizationId },
    include: { items: true },
  });
  if (!purchase) throw new ApiError(404, "Purchase not found.");
  if (purchase.status !== PurchaseStatus.DRAFT) {
    throw new ApiError(409, "Only draft purchases can be edited.");
  }
  return purchase;
}

async function recalculatePurchase(
  transaction: PurchaseTransaction,
  organizationId: string,
  purchaseId: string,
  taxAmount?: Prisma.Decimal,
) {
  const [items, purchase] = await Promise.all([
    transaction.purchaseItem.findMany({
      where: { organizationId, purchaseId },
      select: { quantity: true, unitCost: true },
    }),
    transaction.purchase.findFirst({
      where: { organizationId, id: purchaseId },
      select: { taxAmount: true },
    }),
  ]);
  if (!purchase) throw new ApiError(404, "Purchase not found.");
  const totals = computeTotals(items, taxAmount ?? purchase.taxAmount);
  return transaction.purchase.update({
    where: { id: purchaseId, organizationId },
    data: {
      ...(taxAmount ? { taxAmount } : {}),
      subtotal: totals.subtotal,
      totalAmount: totals.totalAmount,
    },
  });
}

export async function updatePurchase(
  organizationId: string,
  actorId: string,
  purchaseId: string,
  input: UpdatePurchaseInput,
) {
  try {
    return await getPrismaClient().$transaction(async (transaction) => {
      await lockPurchase(transaction, organizationId, purchaseId);
      const current = await findPurchaseForUpdate(transaction, organizationId, purchaseId);
      const supplierId = input.supplierId ?? current.supplierId;
      const warehouseId = input.warehouseId ?? current.warehouseId;
      if (input.supplierId || input.warehouseId) {
        await assertSupplierAndWarehouse(
          transaction,
          organizationId,
          supplierId,
          warehouseId,
        );
      }
      const taxAmount = input.taxAmount === undefined
        ? undefined
        : decimal(input.taxAmount);
      const totals = computeTotals(current.items, taxAmount ?? current.taxAmount);
      const purchase = await transaction.purchase.update({
        where: { id: purchaseId, organizationId },
        data: {
          ...input,
          ...(taxAmount ? { taxAmount } : {}),
          subtotal: totals.subtotal,
          totalAmount: totals.totalAmount,
        },
        include: purchaseDetailInclude,
      });
      await transaction.auditLog.create({
        data: {
          organizationId,
          userId: actorId,
          action: "purchase.update",
          permissionKey: "purchase_order:create",
          result: "SUCCESS",
          details: { purchaseId, fields: Object.keys(input) },
        },
      });
      return formatPurchase(purchase);
    });
  } catch (error) {
    if (prismaCode(error, "P2002")) {
      throw new ApiError(409, "A purchase with this order number already exists.");
    }
    throw error;
  }
}

export async function addPurchaseItem(
  organizationId: string,
  actorId: string,
  purchaseId: string,
  input: PurchaseItemInput,
) {
  return getPrismaClient().$transaction(async (transaction) => {
    await lockPurchase(transaction, organizationId, purchaseId);
    const purchase = await findPurchaseForUpdate(transaction, organizationId, purchaseId);
    await assertProducts(transaction, organizationId, [input.productId]);
    const existing = await transaction.purchaseItem.findFirst({
      where: { organizationId, purchaseId, productId: input.productId },
      select: { id: true },
    });
    if (existing) throw new ApiError(409, "Product already exists on this purchase.");
    await transaction.purchaseItem.create({
      data: {
        id: randomUUID(),
        organizationId,
        purchaseId,
        productId: input.productId,
        quantity: decimal(input.quantity),
        unitCost: decimal(input.unitCost),
        lineTotal: lineTotal(input.quantity, input.unitCost),
      },
    });
    await recalculatePurchase(transaction, organizationId, purchaseId, purchase.taxAmount);
    await transaction.auditLog.create({
      data: {
        organizationId,
        userId: actorId,
        action: "purchase.item.add",
        permissionKey: "purchase_order:create",
        result: "SUCCESS",
        details: { purchaseId, productId: input.productId },
      },
    });
    const result = await transaction.purchase.findFirst({
      where: { organizationId, id: purchaseId },
      include: purchaseDetailInclude,
    });
    if (!result) throw new ApiError(404, "Purchase not found.");
    return formatPurchase(result);
  });
}

export async function updatePurchaseItem(
  organizationId: string,
  actorId: string,
  purchaseId: string,
  itemId: string,
  input: UpdatePurchaseItemInput,
) {
  return getPrismaClient().$transaction(async (transaction) => {
    await lockPurchase(transaction, organizationId, purchaseId);
    const purchase = await findPurchaseForUpdate(transaction, organizationId, purchaseId);
    const item = purchase.items.find((entry) => entry.id === itemId);
    if (!item) throw new ApiError(404, "Purchase item not found.");
    const quantity = input.quantity ?? item.quantity;
    const unitCost = input.unitCost ?? item.unitCost;
    await transaction.purchaseItem.update({
      where: { id: itemId, organizationId, purchaseId },
      data: {
        quantity: decimal(quantity),
        unitCost: decimal(unitCost),
        lineTotal: lineTotal(quantity, unitCost),
      },
    });
    await recalculatePurchase(transaction, organizationId, purchaseId, purchase.taxAmount);
    await transaction.auditLog.create({
      data: {
        organizationId,
        userId: actorId,
        action: "purchase.item.update",
        permissionKey: "purchase_order:create",
        result: "SUCCESS",
        details: { purchaseId, itemId, fields: Object.keys(input) },
      },
    });
    const result = await transaction.purchase.findFirst({
      where: { organizationId, id: purchaseId },
      include: purchaseDetailInclude,
    });
    if (!result) throw new ApiError(404, "Purchase not found.");
    return formatPurchase(result);
  });
}

export async function removePurchaseItem(
  organizationId: string,
  actorId: string,
  purchaseId: string,
  itemId: string,
) {
  return getPrismaClient().$transaction(async (transaction) => {
    await lockPurchase(transaction, organizationId, purchaseId);
    const purchase = await findPurchaseForUpdate(transaction, organizationId, purchaseId);
    const item = purchase.items.find((entry) => entry.id === itemId);
    if (!item) throw new ApiError(404, "Purchase item not found.");
    await transaction.purchaseItem.delete({
      where: { id: itemId, organizationId, purchaseId },
    });
    await recalculatePurchase(transaction, organizationId, purchaseId, purchase.taxAmount);
    await transaction.auditLog.create({
      data: {
        organizationId,
        userId: actorId,
        action: "purchase.item.remove",
        permissionKey: "purchase_order:create",
        result: "SUCCESS",
        details: { purchaseId, itemId },
      },
    });
    return { success: true };
  });
}

export async function confirmPurchase(
  organizationId: string,
  actorId: string,
  purchaseId: string,
) {
  return getPrismaClient().$transaction(async (transaction) => {
    await lockPurchase(transaction, organizationId, purchaseId);
    const purchase = await transaction.purchase.findFirst({
      where: { organizationId, id: purchaseId },
      include: { _count: { select: { items: true } } },
    });
    if (!purchase) throw new ApiError(404, "Purchase not found.");
    if (purchase.status !== PurchaseStatus.DRAFT) {
      throw new ApiError(409, "Only draft purchases can be confirmed.");
    }
    if (purchase._count.items === 0) {
      throw new ApiError(409, "A purchase must contain at least one item.");
    }
    const confirmed = await transaction.purchase.update({
      where: { id: purchaseId, organizationId },
      data: { status: PurchaseStatus.CONFIRMED, confirmedAt: new Date() },
      include: purchaseDetailInclude,
    });
    await transaction.auditLog.create({
      data: {
        organizationId,
        userId: actorId,
        action: "purchase.confirm",
        permissionKey: "purchase_order:approve",
        result: "SUCCESS",
        details: { purchaseId },
      },
    });
    return formatPurchase(confirmed);
  });
}

export async function cancelPurchase(
  organizationId: string,
  actorId: string,
  purchaseId: string,
) {
  return getPrismaClient().$transaction(async (transaction) => {
    await lockPurchase(transaction, organizationId, purchaseId);
    const purchase = await transaction.purchase.findFirst({
      where: { organizationId, id: purchaseId },
    });
    if (!purchase) throw new ApiError(404, "Purchase not found.");
    if (
      purchase.status !== PurchaseStatus.DRAFT &&
      purchase.status !== PurchaseStatus.CONFIRMED &&
      purchase.status !== PurchaseStatus.PARTIALLY_RECEIVED
    ) {
      throw new ApiError(409, "This purchase cannot be cancelled in its current state.");
    }
    const cancelled = await transaction.purchase.update({
      where: { id: purchaseId, organizationId },
      data: { status: PurchaseStatus.CANCELLED, cancelledAt: new Date() },
      include: purchaseDetailInclude,
    });
    await transaction.auditLog.create({
      data: {
        organizationId,
        userId: actorId,
        action: "purchase.cancel",
        permissionKey: "purchase_order:approve",
        result: "SUCCESS",
        details: { purchaseId, previousStatus: purchase.status },
      },
    });
    return formatPurchase(cancelled);
  });
}

export async function receivePurchase(
  organizationId: string,
  actorId: string,
  purchaseId: string,
  input: ReceivePurchaseInput,
  idempotencyKey: string,
) {
  const operation = "purchase.receive";
  const requestHash = receiptRequestHash(purchaseId, input);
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
      const replay = purchaseReceiptResultSchema.safeParse(previous.response);
      if (!replay.success) throw new Error("Stored purchase receipt response is invalid.");
      return replay.data;
    }

    await lockPurchase(transaction, organizationId, purchaseId);
    const purchase = await transaction.purchase.findFirst({
      where: { organizationId, id: purchaseId },
      include: { items: true },
    });
    if (!purchase) throw new ApiError(404, "Purchase not found.");
    if (
      purchase.status !== PurchaseStatus.CONFIRMED &&
      purchase.status !== PurchaseStatus.PARTIALLY_RECEIVED
    ) {
      throw new ApiError(409, "Only confirmed or partially received purchases can be received.");
    }
    const requestedItems = input.items ?? purchase.items.flatMap((item) => {
      const remaining = item.quantity.minus(item.receivedQuantity);
      return remaining.greaterThan(0)
        ? [{ purchaseItemId: item.id, quantity: remaining }]
        : [];
    });
    if (requestedItems.length === 0) {
      throw new ApiError(409, "There are no remaining quantities to receive.");
    }
    const receivedQuantities = validateReceiptQuantities(purchase.items, requestedItems);
    const receiptId = randomUUID();
    const recordId = randomUUID();
    const receivedAt = new Date();
    const receiptItems = [...receivedQuantities.entries()]
      .map(([purchaseItemId, quantity]) => ({
        purchaseItemId,
        quantity,
        item: purchase.items.find((entry) => entry.id === purchaseItemId)!,
      }))
      .sort((left, right) =>
        left.item.productId.localeCompare(right.item.productId),
      );

    await transaction.purchaseReceipt.create({
      data: {
        id: receiptId,
        organizationId,
        purchaseId,
        receivedAt,
      },
    });

    const receivedResultItems: Array<{
      purchaseItemId: string;
      productId: string;
      quantity: string;
      movementId: string;
      onHandQuantity: string;
    }> = [];
    for (const entry of receiptItems) {
      const stock = await applyInventoryAdjustment(transaction, {
        organizationId,
        productId: entry.item.productId,
        warehouseId: purchase.warehouseId,
        operation: "INCREASE",
        quantity: entry.quantity,
        movementType: StockMovementType.PURCHASE_RECEIPT,
        referenceType: "PURCHASE_RECEIPT",
        referenceId: receiptId,
        actorId,
      });
      await transaction.purchaseItem.update({
        where: {
          id: entry.item.id,
          organizationId,
          purchaseId,
        },
        data: { receivedQuantity: { increment: entry.quantity } },
      });
      await transaction.purchaseReceiptItem.create({
        data: {
          id: randomUUID(),
          organizationId,
          purchaseId,
          receiptId,
          purchaseItemId: entry.item.id,
          quantity: entry.quantity,
        },
      });
      receivedResultItems.push({
        purchaseItemId: entry.item.id,
        productId: entry.item.productId,
        quantity: entry.quantity.toFixed(3),
        movementId: stock.movement.id,
        onHandQuantity: stock.inventory.quantity.toFixed(3),
      });
    }

    const status = statusAfterReceipt(purchase.items, receivedQuantities);
    await transaction.purchase.update({
      where: { id: purchaseId, organizationId },
      data: {
        status,
        ...(status === PurchaseStatus.RECEIVED ? { receivedAt } : {}),
      },
    });
    const result = {
      receipt: {
        id: receiptId,
        purchaseId,
        receivedAt: receivedAt.toISOString(),
        items: receivedResultItems,
      },
      purchaseStatus: status,
    };
    await transaction.idempotencyRecord.create({
      data: {
        id: recordId,
        organizationId,
        operation,
        key: idempotencyKey,
        requestHash,
        entityType: "PurchaseReceipt",
        entityId: receiptId,
        status: "COMPLETED",
        response: result,
      },
    });
    await transaction.auditLog.create({
      data: {
        organizationId,
        userId: actorId,
        action: "purchase.receive",
        permissionKey: "grn:create",
        result: "SUCCESS",
        details: {
          purchaseId,
          receiptId,
          purchaseStatus: status,
          items: receivedResultItems,
        },
      },
    });
    return result;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}

export async function listPurchaseReceipts(
  organizationId: string,
  purchaseId: string,
) {
  const purchase = await getPrismaClient().purchase.findFirst({
    where: { id: purchaseId, organizationId },
    select: { id: true },
  });
  if (!purchase) throw new ApiError(404, "Purchase not found.");
  return getPrismaClient().purchaseReceipt.findMany({
    where: { organizationId, purchaseId },
    include: {
      items: {
        include: {
          purchaseItem: {
            include: { product: { select: { id: true, sku: true, name: true } } },
          },
        },
      },
    },
    orderBy: { receivedAt: "desc" },
  });
}

export async function getPurchaseReceipt(
  organizationId: string,
  purchaseId: string,
  receiptId: string,
) {
  return getPrismaClient().purchaseReceipt.findFirst({
    where: { organizationId, purchaseId, id: receiptId },
    include: {
      items: {
        include: {
          purchaseItem: {
            include: { product: { select: { id: true, sku: true, name: true } } },
          },
        },
      },
    },
  });
}