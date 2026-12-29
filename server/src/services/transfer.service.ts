import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "../generated/prisma/client";
import { StockMovementType, StockTransferStatus } from "../generated/prisma/enums";
import { getPrismaClient } from "../lib/prisma";
import { ApiError } from "../utils/ApiError";
import { applyInventoryAdjustment } from "./inventory.service";
import {
  transferDispatchResultSchema,
  transferReceiptResultSchema,
} from "../validators/transfer.validator";
import type {
  CreateTransferInput,
  TransferItemInput,
  TransferListQuery,
  TransferReceiptInput,
  UpdateTransferInput,
} from "../validators/transfer.validator";

type TransferTransaction = Prisma.TransactionClient;
type DecimalInput = string | number | Prisma.Decimal;

function prismaCode(error: unknown, code: string): boolean {
  return error !== null && typeof error === "object" &&
    "code" in error && error.code === code;
}

function decimal(value: DecimalInput): Prisma.Decimal {
  return new Prisma.Decimal(value.toString());
}

export interface TransferItemState {
  id: string;
  productId: string;
  quantity: DecimalInput;
  receivedQuantity: DecimalInput;
}

export interface TransferReceiptQuantity {
  transferItemId: string;
  quantity: DecimalInput;
}

export type TransferAction = "APPROVE" | "DISPATCH" | "CANCEL";

const transferActionNames: Record<TransferAction, string> = {
  APPROVE: "approved",
  DISPATCH: "dispatched",
  CANCEL: "cancelled",
};

export function transferStatusAfterAction(
  current: StockTransferStatus,
  action: TransferAction,
): StockTransferStatus {
  if (action === "APPROVE" && current === StockTransferStatus.DRAFT) {
    return StockTransferStatus.APPROVED;
  }
  if (action === "DISPATCH" && current === StockTransferStatus.APPROVED) {
    return StockTransferStatus.DISPATCHED;
  }
  if (
    action === "CANCEL" &&
    (current === StockTransferStatus.DRAFT || current === StockTransferStatus.APPROVED)
  ) {
    return StockTransferStatus.CANCELLED;
  }
  throw new ApiError(
    409,
    `A transfer in ${current} status cannot be ${transferActionNames[action]}.`,
  );
}

export function validateTransferReceiptQuantities(
  transferItems: readonly TransferItemState[],
  requestedItems: readonly TransferReceiptQuantity[],
): Map<string, Prisma.Decimal> {
  const itemById = new Map(transferItems.map((item) => [item.id, item]));
  const quantities = new Map<string, Prisma.Decimal>();
  for (const requested of requestedItems) {
    const item = itemById.get(requested.transferItemId);
    if (!item) {
      throw new ApiError(400, "Receipt contains an item not belonging to this transfer.");
    }
    const quantity = decimal(requested.quantity);
    if (quantity.lessThanOrEqualTo(0)) {
      throw new ApiError(400, "Receipt quantities must be positive.");
    }
    const remaining = decimal(item.quantity).minus(item.receivedQuantity);
    if (quantity.greaterThan(remaining)) {
      throw new ApiError(409, "Receipt quantity exceeds the remaining dispatched quantity.");
    }
    quantities.set(item.id, quantity);
  }
  return quantities;
}

export function transferStatusAfterReceipt(
  transferItems: readonly TransferItemState[],
  receivedNow: ReadonlyMap<string, Prisma.Decimal>,
): StockTransferStatus {
  const complete = transferItems.every((item) =>
    decimal(item.receivedQuantity)
      .plus(receivedNow.get(item.id) ?? new Prisma.Decimal(0))
      .greaterThanOrEqualTo(item.quantity),
  );
  return complete ? StockTransferStatus.RECEIVED : StockTransferStatus.DISPATCHED;
}

export function dispatchRequestHash(transferId: string): string {
  return createHash("sha256")
    .update(JSON.stringify({ transferId, operation: "transfer.dispatch" }))
    .digest("hex");
}

export function receiptRequestHash(
  transferId: string,
  input: TransferReceiptInput,
): string {
  const items = input.items
    ? [...input.items]
      .map(({ transferItemId, quantity }) => ({
        transferItemId,
        quantity: decimal(quantity).toFixed(3),
      }))
      .sort((left, right) => left.transferItemId.localeCompare(right.transferItemId))
    : null;
  return createHash("sha256")
    .update(JSON.stringify({ transferId, items }))
    .digest("hex");
}

async function lockTransfer(
  transaction: TransferTransaction,
  organizationId: string,
  transferId: string,
): Promise<void> {
  await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${organizationId}:transfer:${transferId}`}, 0))`;
}

async function assertWarehouses(
  transaction: TransferTransaction,
  organizationId: string,
  sourceWarehouseId: string,
  destinationWarehouseId: string,
): Promise<void> {
  if (sourceWarehouseId === destinationWarehouseId) {
    throw new ApiError(400, "Source and destination warehouses must be different.");
  }
  const warehouses = await transaction.warehouse.findMany({
    where: {
      organizationId,
      id: { in: [sourceWarehouseId, destinationWarehouseId] },
      status: "ACTIVE",
    },
    select: { id: true },
  });
  if (warehouses.length !== 2) {
    throw new ApiError(404, "Both active warehouses must belong to this organization.");
  }
}

async function assertProducts(
  transaction: TransferTransaction,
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

const transferDetailInclude = {
  sourceWarehouse: { select: { id: true, code: true, name: true } },
  destinationWarehouse: { select: { id: true, code: true, name: true } },
  items: {
    include: { product: { select: { id: true, sku: true, name: true } } },
  },
} satisfies Prisma.StockTransferInclude;

function formatTransfer<T extends {
  items: Array<{
    quantity: Prisma.Decimal;
    receivedQuantity: Prisma.Decimal;
  }>;
}>(transfer: T) {
  return {
    ...transfer,
    items: transfer.items.map((item) => ({
      ...item,
      quantity: item.quantity.toFixed(3),
      receivedQuantity: item.receivedQuantity.toFixed(3),
      remainingQuantity: item.quantity.minus(item.receivedQuantity).toFixed(3),
    })),
  };
}

async function auditTransfer(
  transaction: TransferTransaction,
  organizationId: string,
  actorId: string,
  action: string,
  permissionKey: string,
  transferId: string,
  details: Prisma.InputJsonObject,
): Promise<void> {
  await transaction.auditLog.create({
    data: {
      organizationId,
      userId: actorId,
      action,
      permissionKey,
      result: "SUCCESS",
      details: { transferId, ...details },
    },
  });
}

export async function createTransfer(
  organizationId: string,
  actorId: string,
  input: CreateTransferInput,
) {
  try {
    return await getPrismaClient().$transaction(async (transaction) => {
      await assertWarehouses(
        transaction,
        organizationId,
        input.sourceWarehouseId,
        input.destinationWarehouseId,
      );
      await assertProducts(
        transaction,
        organizationId,
        input.items.map((item) => item.productId),
      );
      const transfer = await transaction.stockTransfer.create({
        data: {
          id: randomUUID(),
          organizationId,
          sourceWarehouseId: input.sourceWarehouseId,
          destinationWarehouseId: input.destinationWarehouseId,
          transferNumber: input.transferNumber,
          items: {
            create: input.items.map((item) => ({
              id: randomUUID(),
              organizationId,
              productId: item.productId,
              quantity: decimal(item.quantity),
            })),
          },
        },
        include: transferDetailInclude,
      });
      await auditTransfer(
        transaction,
        organizationId,
        actorId,
        "transfer.create",
        "transfer:create",
        transfer.id,
        { transferNumber: transfer.transferNumber },
      );
      return formatTransfer(transfer);
    });
  } catch (error) {
    if (prismaCode(error, "P2002")) {
      throw new ApiError(409, "A transfer with this number already exists.");
    }
    throw error;
  }
}

export async function listTransfers(
  organizationId: string,
  query: TransferListQuery,
) {
  const where: Prisma.StockTransferWhereInput = { organizationId };
  if (query.status) where.status = query.status;
  if (query.sourceWarehouseId) where.sourceWarehouseId = query.sourceWarehouseId;
  if (query.destinationWarehouseId) {
    where.destinationWarehouseId = query.destinationWarehouseId;
  }
  if (query.from || query.to) {
    where.createdAt = {
      ...(query.from ? { gte: new Date(query.from) } : {}),
      ...(query.to ? { lte: new Date(query.to) } : {}),
    };
  }
  if (query.search) {
    where.transferNumber = { contains: query.search, mode: "insensitive" };
  }
  const prisma = getPrismaClient();
  const [transfers, total] = await Promise.all([
    prisma.stockTransfer.findMany({
      where,
      include: {
        sourceWarehouse: { select: { id: true, code: true, name: true } },
        destinationWarehouse: { select: { id: true, code: true, name: true } },
        _count: { select: { items: true } },
      },
      orderBy: { [query.sortBy]: query.sortOrder },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.stockTransfer.count({ where }),
  ]);
  return {
    transfers,
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      pages: Math.ceil(total / query.pageSize),
    },
  };
}

export async function getTransfer(organizationId: string, transferId: string) {
  const prisma = getPrismaClient();
  const transfer = await prisma.stockTransfer.findFirst({
    where: { id: transferId, organizationId },
    include: transferDetailInclude,
  });
  if (!transfer) return null;
  const movements = await prisma.stockMovement.findMany({
    where: {
      organizationId,
      referenceId: transferId,
      referenceType: { in: ["STOCK_TRANSFER_DISPATCH", "STOCK_TRANSFER_RECEIPT"] },
    },
    include: {
      product: { select: { id: true, sku: true, name: true } },
      warehouse: { select: { id: true, code: true, name: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  return { ...formatTransfer(transfer), movements };
}

async function findDraftTransfer(
  transaction: TransferTransaction,
  organizationId: string,
  transferId: string,
) {
  const transfer = await transaction.stockTransfer.findFirst({
    where: { id: transferId, organizationId },
    include: { items: true },
  });
  if (!transfer) throw new ApiError(404, "Transfer not found.");
  if (transfer.status !== StockTransferStatus.DRAFT) {
    throw new ApiError(409, "Only draft transfers can be edited.");
  }
  return transfer;
}

export async function updateTransfer(
  organizationId: string,
  actorId: string,
  transferId: string,
  input: UpdateTransferInput,
) {
  try {
    return await getPrismaClient().$transaction(async (transaction) => {
      await lockTransfer(transaction, organizationId, transferId);
      const current = await findDraftTransfer(transaction, organizationId, transferId);
      const sourceWarehouseId = input.sourceWarehouseId ?? current.sourceWarehouseId;
      const destinationWarehouseId =
        input.destinationWarehouseId ?? current.destinationWarehouseId;
      if (
        input.sourceWarehouseId !== undefined ||
        input.destinationWarehouseId !== undefined
      ) {
        await assertWarehouses(
          transaction,
          organizationId,
          sourceWarehouseId,
          destinationWarehouseId,
        );
      }
      const transfer = await transaction.stockTransfer.update({
        where: { id: transferId, organizationId },
        data: input,
        include: transferDetailInclude,
      });
      await auditTransfer(
        transaction,
        organizationId,
        actorId,
        "transfer.update",
        "transfer:create",
        transferId,
        { fields: Object.keys(input) },
      );
      return formatTransfer(transfer);
    });
  } catch (error) {
    if (prismaCode(error, "P2002")) {
      throw new ApiError(409, "A transfer with this number already exists.");
    }
    throw error;
  }
}

export async function addTransferItem(
  organizationId: string,
  actorId: string,
  transferId: string,
  input: TransferItemInput,
) {
  try {
    return await getPrismaClient().$transaction(async (transaction) => {
      await lockTransfer(transaction, organizationId, transferId);
      await findDraftTransfer(transaction, organizationId, transferId);
      await assertProducts(transaction, organizationId, [input.productId]);
      await transaction.stockTransferItem.create({
        data: {
          id: randomUUID(),
          organizationId,
          transferId,
          productId: input.productId,
          quantity: decimal(input.quantity),
        },
      });
      await auditTransfer(
        transaction,
        organizationId,
        actorId,
        "transfer.item.add",
        "transfer:create",
        transferId,
        { productId: input.productId },
      );
      const transfer = await transaction.stockTransfer.findFirst({
        where: { id: transferId, organizationId },
        include: transferDetailInclude,
      });
      if (!transfer) throw new ApiError(404, "Transfer not found.");
      return formatTransfer(transfer);
    });
  } catch (error) {
    if (prismaCode(error, "P2002")) {
      throw new ApiError(409, "Product already exists on this transfer.");
    }
    throw error;
  }
}

export async function updateTransferItem(
  organizationId: string,
  actorId: string,
  transferId: string,
  itemId: string,
  quantity: TransferItemInput["quantity"],
) {
  return getPrismaClient().$transaction(async (transaction) => {
    await lockTransfer(transaction, organizationId, transferId);
    const transfer = await findDraftTransfer(transaction, organizationId, transferId);
    if (!transfer.items.some((item) => item.id === itemId)) {
      throw new ApiError(404, "Transfer item not found.");
    }
    await transaction.stockTransferItem.update({
      where: { id: itemId, organizationId, transferId },
      data: { quantity: decimal(quantity) },
    });
    await auditTransfer(
      transaction,
      organizationId,
      actorId,
      "transfer.item.update",
      "transfer:create",
      transferId,
      { itemId },
    );
    const updated = await transaction.stockTransfer.findFirst({
      where: { id: transferId, organizationId },
      include: transferDetailInclude,
    });
    if (!updated) throw new ApiError(404, "Transfer not found.");
    return formatTransfer(updated);
  });
}

export async function removeTransferItem(
  organizationId: string,
  actorId: string,
  transferId: string,
  itemId: string,
): Promise<void> {
  await getPrismaClient().$transaction(async (transaction) => {
    await lockTransfer(transaction, organizationId, transferId);
    const transfer = await findDraftTransfer(transaction, organizationId, transferId);
    if (!transfer.items.some((item) => item.id === itemId)) {
      throw new ApiError(404, "Transfer item not found.");
    }
    await transaction.stockTransferItem.delete({
      where: { id: itemId, organizationId, transferId },
    });
    await auditTransfer(
      transaction,
      organizationId,
      actorId,
      "transfer.item.remove",
      "transfer:create",
      transferId,
      { itemId },
    );
  });
}

export async function confirmTransfer(
  organizationId: string,
  actorId: string,
  transferId: string,
) {
  return getPrismaClient().$transaction(async (transaction) => {
    await lockTransfer(transaction, organizationId, transferId);
    const transfer = await transaction.stockTransfer.findFirst({
      where: { id: transferId, organizationId },
      include: { items: true },
    });
    if (!transfer) throw new ApiError(404, "Transfer not found.");
    const status = transferStatusAfterAction(transfer.status, "APPROVE");
    if (transfer.items.length === 0) {
      throw new ApiError(409, "A transfer must contain at least one item.");
    }
    await assertWarehouses(
      transaction,
      organizationId,
      transfer.sourceWarehouseId,
      transfer.destinationWarehouseId,
    );
    await assertProducts(
      transaction,
      organizationId,
      transfer.items.map((item) => item.productId),
    );
    const confirmed = await transaction.stockTransfer.update({
      where: { id: transferId, organizationId },
      data: { status, approvedAt: new Date() },
      include: transferDetailInclude,
    });
    await auditTransfer(
      transaction,
      organizationId,
      actorId,
      "transfer.approve",
      "transfer:approve",
      transferId,
      {},
    );
    return formatTransfer(confirmed);
  });
}

export async function cancelTransfer(
  organizationId: string,
  actorId: string,
  transferId: string,
) {
  return getPrismaClient().$transaction(async (transaction) => {
    await lockTransfer(transaction, organizationId, transferId);
    const transfer = await transaction.stockTransfer.findFirst({
      where: { id: transferId, organizationId },
    });
    if (!transfer) throw new ApiError(404, "Transfer not found.");
    const status = transferStatusAfterAction(transfer.status, "CANCEL");
    const cancelled = await transaction.stockTransfer.update({
      where: { id: transferId, organizationId },
      data: { status, cancelledAt: new Date() },
      include: transferDetailInclude,
    });
    await auditTransfer(
      transaction,
      organizationId,
      actorId,
      "transfer.cancel",
      "transfer:approve",
      transferId,
      { previousStatus: transfer.status },
    );
    return formatTransfer(cancelled);
  });
}

export async function dispatchTransfer(
  organizationId: string,
  actorId: string,
  transferId: string,
  idempotencyKey: string,
) {
  const operation = "transfer.dispatch";
  const requestHash = dispatchRequestHash(transferId);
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
      const replay = transferDispatchResultSchema.safeParse(previous.response);
      if (!replay.success) throw new Error("Stored transfer dispatch response is invalid.");
      return replay.data;
    }

    await lockTransfer(transaction, organizationId, transferId);
    const transfer = await transaction.stockTransfer.findFirst({
      where: { id: transferId, organizationId },
      include: { items: true },
    });
    if (!transfer) throw new ApiError(404, "Transfer not found.");
    const status = transferStatusAfterAction(transfer.status, "DISPATCH");
    if (transfer.items.length === 0) {
      throw new ApiError(409, "A transfer must contain at least one item.");
    }

    const movements: Array<{
      id: string;
      productId: string;
      quantity: string;
      quantityBefore: string;
      quantityAfter: string;
    }> = [];
    const items = [...transfer.items].sort((left, right) =>
      left.productId.localeCompare(right.productId),
    );
    for (const item of items) {
      const adjustment = await applyInventoryAdjustment(transaction, {
        organizationId,
        productId: item.productId,
        warehouseId: transfer.sourceWarehouseId,
        operation: "DECREASE",
        quantity: item.quantity,
        movementType: StockMovementType.TRANSFER_OUT,
        referenceType: "STOCK_TRANSFER_DISPATCH",
        referenceId: transferId,
        actorId,
      });
      movements.push({
        id: adjustment.movement.id,
        productId: item.productId,
        quantity: adjustment.movement.quantity.toFixed(3),
        quantityBefore: adjustment.movement.quantityBefore.toFixed(3),
        quantityAfter: adjustment.movement.quantityAfter.toFixed(3),
      });
    }

    const dispatchedAt = new Date();
    await transaction.stockTransfer.update({
      where: { id: transferId, organizationId },
      data: { status, dispatchedAt },
    });
    const result = {
      transferId,
      status,
      dispatchedAt: dispatchedAt.toISOString(),
      movements,
    };
    await transaction.idempotencyRecord.create({
      data: {
        id: randomUUID(),
        organizationId,
        operation,
        key: idempotencyKey,
        requestHash,
        entityType: "StockTransfer",
        entityId: transferId,
        status: "COMPLETED",
        response: result,
      },
    });
    await auditTransfer(
      transaction,
      organizationId,
      actorId,
      "transfer.dispatch",
      "transfer:dispatch",
      transferId,
      { movements },
    );
    return result;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}

export async function receiveTransfer(
  organizationId: string,
  actorId: string,
  transferId: string,
  input: TransferReceiptInput,
  idempotencyKey: string,
) {
  const operation = "transfer.receive";
  const requestHash = receiptRequestHash(transferId, input);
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
      const replay = transferReceiptResultSchema.safeParse(previous.response);
      if (!replay.success) throw new Error("Stored transfer receipt response is invalid.");
      return replay.data;
    }

    await lockTransfer(transaction, organizationId, transferId);
    const transfer = await transaction.stockTransfer.findFirst({
      where: { id: transferId, organizationId },
      include: { items: true },
    });
    if (!transfer) throw new ApiError(404, "Transfer not found.");
    if (transfer.status !== StockTransferStatus.DISPATCHED) {
      throw new ApiError(409, "Only dispatched transfers can be received.");
    }
    const requestedItems = input.items ?? transfer.items.flatMap((item) => {
      const remaining = item.quantity.minus(item.receivedQuantity);
      return remaining.greaterThan(0)
        ? [{ transferItemId: item.id, quantity: remaining }]
        : [];
    });
    if (requestedItems.length === 0) {
      throw new ApiError(409, "There are no remaining quantities to receive.");
    }
    const receivedQuantities = validateTransferReceiptQuantities(
      transfer.items,
      requestedItems,
    );
    const receivedAt = new Date();
    const receivedItems: Array<{
      transferItemId: string;
      productId: string;
      quantity: string;
      movementId: string;
      onHandQuantity: string;
    }> = [];
    const items = [...receivedQuantities.entries()]
      .map(([transferItemId, quantity]) => ({
        transferItemId,
        quantity,
        item: transfer.items.find((entry) => entry.id === transferItemId)!,
      }))
      .sort((left, right) => left.item.productId.localeCompare(right.item.productId));

    for (const entry of items) {
      const adjustment = await applyInventoryAdjustment(transaction, {
        organizationId,
        productId: entry.item.productId,
        warehouseId: transfer.destinationWarehouseId,
        operation: "INCREASE",
        quantity: entry.quantity,
        movementType: StockMovementType.TRANSFER_IN,
        referenceType: "STOCK_TRANSFER_RECEIPT",
        referenceId: transferId,
        actorId,
      });
      await transaction.stockTransferItem.update({
        where: {
          id: entry.item.id,
          organizationId,
          transferId,
        },
        data: { receivedQuantity: { increment: entry.quantity } },
      });
      receivedItems.push({
        transferItemId: entry.item.id,
        productId: entry.item.productId,
        quantity: entry.quantity.toFixed(3),
        movementId: adjustment.movement.id,
        onHandQuantity: adjustment.inventory.quantity.toFixed(3),
      });
    }

    const status = transferStatusAfterReceipt(transfer.items, receivedQuantities);
    await transaction.stockTransfer.update({
      where: { id: transferId, organizationId },
      data: {
        status,
        ...(status === StockTransferStatus.RECEIVED ? { receivedAt } : {}),
      },
    });
    const result = {
      transferId,
      status,
      receivedAt: receivedAt.toISOString(),
      items: receivedItems,
    };
    await transaction.idempotencyRecord.create({
      data: {
        id: randomUUID(),
        organizationId,
        operation,
        key: idempotencyKey,
        requestHash,
        entityType: "StockTransfer",
        entityId: transferId,
        status: "COMPLETED",
        response: result,
      },
    });
    await auditTransfer(
      transaction,
      organizationId,
      actorId,
      "transfer.receive",
      "transfer:receive",
      transferId,
      { status, items: receivedItems },
    );
    return result;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}
