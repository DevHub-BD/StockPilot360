import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "../generated/prisma/client";
import { StockMovementType } from "../generated/prisma/enums";
import { getPrismaClient } from "../lib/prisma";
import { ApiError } from "../utils/ApiError";
import type {
  InventoryFilterQuery,
  InventoryListQuery,
  InventoryMovementQuery,
  StockAdjustmentInput,
} from "../validators/inventory.validator";
import { inventoryAdjustmentResultSchema } from "../validators/inventory.validator";

type StockStatus = "OUT_OF_STOCK" | "LOW_STOCK" | "IN_STOCK";

export interface InventoryAdjustmentResult {
  inventory: {
    id: string;
    productId: string;
    warehouseId: string;
    quantity: string;
    reservedQuantity: string;
    availableQuantity: string;
  };
  movement: {
    id: string;
    type: StockMovementType;
    quantity: string;
    quantityBefore: string;
    quantityAfter: string;
    reason: string;
    createdAt: string;
  };
}

export function availableQuantity(
  quantity: Prisma.Decimal | string | number,
  reservedQuantity: Prisma.Decimal | string | number,
): Prisma.Decimal {
  return new Prisma.Decimal(quantity).minus(reservedQuantity);
}

export function stockStatus(
  quantity: Prisma.Decimal | string | number,
  reservedQuantity: Prisma.Decimal | string | number,
  reorderLevel: Prisma.Decimal | string | number,
): StockStatus {
  const available = availableQuantity(quantity, reservedQuantity);
  if (available.lessThanOrEqualTo(0)) return "OUT_OF_STOCK";
  if (available.lessThanOrEqualTo(reorderLevel)) return "LOW_STOCK";
  return "IN_STOCK";
}

export function calculateAdjustment(
  currentQuantity: Prisma.Decimal | string | number,
  reservedQuantity: Prisma.Decimal | string | number,
  operation: StockAdjustmentInput["operation"],
  requestedQuantity: Prisma.Decimal | string | number,
): { before: Prisma.Decimal; after: Prisma.Decimal; delta: Prisma.Decimal } {
  const before = new Prisma.Decimal(currentQuantity);
  const reserved = new Prisma.Decimal(reservedQuantity);
  const requested = new Prisma.Decimal(requestedQuantity);

  if (requested.isNegative()) {
    throw new ApiError(400, "Adjustment quantity cannot be negative.");
  }
  if (operation !== "SET" && requested.isZero()) {
    throw new ApiError(400, "Adjustment quantity must be positive.");
  }

  const after =
    operation === "INCREASE"
      ? before.plus(requested)
      : operation === "DECREASE"
        ? before.minus(requested)
        : requested;

  if (after.isNegative()) {
    throw new ApiError(409, "Adjustment would make inventory negative.");
  }
  if (after.lessThan(reserved)) {
    throw new ApiError(
      409,
      "On-hand quantity cannot be lower than reserved quantity.",
    );
  }

  return { before, after, delta: after.minus(before) };
}

export async function applyInventoryAdjustment(
  transaction: Prisma.TransactionClient,
  input: {
    organizationId: string;
    productId: string;
    warehouseId: string;
    operation: StockAdjustmentInput["operation"];
    quantity: Prisma.Decimal | string | number;
    movementType: StockMovementType;
    referenceType: string;
    referenceId: string;
    actorId: string;
  },
) {
  const { organizationId, productId, warehouseId } = input;
  await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${organizationId}:stock:${productId}:${warehouseId}`}, 0))`;
  const [product, warehouse] = await Promise.all([
    transaction.product.findFirst({
      where: { organizationId, id: productId, status: { not: "ARCHIVED" } },
      select: { id: true },
    }),
    transaction.warehouse.findFirst({
      where: { organizationId, id: warehouseId, status: "ACTIVE" },
      select: { id: true },
    }),
  ]);
  if (!product) throw new ApiError(404, "Product not found in this organization.");
  if (!warehouse) {
    throw new ApiError(404, "Active warehouse not found in this organization.");
  }

  let inventory = await transaction.inventory.findUnique({
    where: {
      organizationId_productId_warehouseId: {
        organizationId,
        productId,
        warehouseId,
      },
    },
  });
  if (!inventory) {
    inventory = await transaction.inventory.create({
      data: { id: randomUUID(), organizationId, productId, warehouseId },
    });
  }

  const adjustment = calculateAdjustment(
    inventory.quantity,
    inventory.reservedQuantity,
    input.operation,
    input.quantity,
  );
  const updated = await transaction.inventory.update({
    where: { id: inventory.id, organizationId },
    data: { quantity: adjustment.after },
  });
  const movement = await transaction.stockMovement.create({
    data: {
      id: randomUUID(),
      organizationId,
      inventoryId: updated.id,
      productId,
      warehouseId,
      type: input.movementType,
      quantity: adjustment.delta,
      quantityBefore: adjustment.before,
      quantityAfter: adjustment.after,
      referenceType: input.referenceType,
      referenceId: input.referenceId,
      performedById: input.actorId,
    },
  });
  return { inventory: updated, movement, ...adjustment };
}

export function adjustmentRequestHash(input: StockAdjustmentInput): string {
  const canonical = JSON.stringify({
    productId: input.productId,
    warehouseId: input.warehouseId,
    operation: input.operation,
    quantity: String(input.quantity),
    reason: input.reason,
  });
  return createHash("sha256").update(canonical).digest("hex");
}

function decimalString(value: Prisma.Decimal): string {
  return value.toFixed(3);
}

function withAvailability<T extends {
  quantity: Prisma.Decimal;
  reservedQuantity: Prisma.Decimal;
  product: { reorderLevel: Prisma.Decimal };
}>(record: T) {
  const available = availableQuantity(record.quantity, record.reservedQuantity);
  return {
    ...record,
    availableQuantity: decimalString(available),
    stockStatus: stockStatus(
      record.quantity,
      record.reservedQuantity,
      record.product.reorderLevel,
    ),
  };
}

function inventoryWhere(
  organizationId: string,
  filters: { warehouseId?: string; categoryId?: string; search?: string },
): Prisma.InventoryWhereInput {
  const where: Prisma.InventoryWhereInput = {
    organizationId,
    product: { is: { status: { not: "ARCHIVED" } } },
  };
  if (filters.warehouseId) where.warehouseId = filters.warehouseId;
  if (filters.categoryId && where.product?.is) {
    where.product.is.categoryId = filters.categoryId;
  }
  if (filters.search) {
    where.AND = [
      {
        OR: [
          { product: { is: { name: { contains: filters.search, mode: "insensitive" } } } },
          { product: { is: { sku: { contains: filters.search, mode: "insensitive" } } } },
        ],
      },
    ];
  }
  return where;
}

type DecoratedInventory = ReturnType<typeof withAvailability> & {
  product: { name: string; sku: string };
  warehouse: { name: string };
  updatedAt: Date;
};

function sortInventory(
  records: DecoratedInventory[],
  sortBy: InventoryListQuery["sortBy"],
  sortOrder: InventoryListQuery["sortOrder"],
) {
  const direction = sortOrder === "asc" ? 1 : -1;
  return records.sort((left, right) => {
    let comparison = 0;
    if (sortBy === "quantity") comparison = left.quantity.comparedTo(right.quantity);
    else if (sortBy === "availableQuantity") {
      comparison = new Prisma.Decimal(left.availableQuantity).comparedTo(right.availableQuantity);
    } else if (sortBy === "productName") {
      comparison = left.product.name.localeCompare(right.product.name);
    } else if (sortBy === "sku") {
      comparison = left.product.sku.localeCompare(right.product.sku);
    } else if (sortBy === "warehouseName") {
      comparison = left.warehouse.name.localeCompare(right.warehouse.name);
    } else {
      comparison = left.updatedAt.getTime() - right.updatedAt.getTime();
    }
    return comparison * direction;
  });
}

function paginate<T>(records: T[], page: number, pageSize: number) {
  const total = records.length;
  return {
    records: records.slice((page - 1) * pageSize, page * pageSize),
    pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) },
  };
}

const inventoryInclude = {
  product: {
    include: { category: { select: { id: true, name: true } } },
  },
  warehouse: { select: { id: true, code: true, name: true, status: true } },
  stockMovements: {
    select: { createdAt: true },
    orderBy: { createdAt: "desc" as const },
    take: 1,
  },
};

export async function listInventory(
  organizationId: string,
  query: InventoryListQuery,
) {
  const where = inventoryWhere(organizationId, query);
  const prisma = getPrismaClient();
  const totalsFor = (quantity: Prisma.Decimal, reserved: Prisma.Decimal) => ({
    onHand: decimalString(quantity),
    reserved: decimalString(reserved),
    available: decimalString(availableQuantity(quantity, reserved)),
  });

  if (query.status || query.sortBy === "availableQuantity") {
    const rows = await prisma.inventory.findMany({
      where,
      include: inventoryInclude,
    });
    const decorated = rows.map((row) => ({
      ...withAvailability(row),
      lastMovementAt: row.stockMovements[0]?.createdAt ?? null,
    }));
    const statusFiltered = query.status
      ? decorated.filter((row) => row.stockStatus === query.status)
      : decorated;
    const sorted = sortInventory(statusFiltered, query.sortBy, query.sortOrder);
    const page = paginate(sorted, query.page, query.pageSize);
    return {
      inventory: page.records,
      pagination: page.pagination,
      totals: totalsFor(
        sumDecimals(rows.map((row) => row.quantity)),
        sumDecimals(rows.map((row) => row.reservedQuantity)),
      ),
    };
  }

  const orderBy: Prisma.InventoryOrderByWithRelationInput =
    query.sortBy === "quantity"
      ? { quantity: query.sortOrder }
      : query.sortBy === "productName"
        ? { product: { name: query.sortOrder } }
        : query.sortBy === "sku"
          ? { product: { sku: query.sortOrder } }
          : query.sortBy === "warehouseName"
            ? { warehouse: { name: query.sortOrder } }
            : { updatedAt: query.sortOrder };
  const [rows, total, aggregate] = await Promise.all([
    prisma.inventory.findMany({
      where,
      include: inventoryInclude,
      orderBy,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.inventory.count({ where }),
    prisma.inventory.aggregate({
      where,
      _sum: { quantity: true, reservedQuantity: true },
    }),
  ]);
  const quantity = aggregate._sum.quantity ?? new Prisma.Decimal(0);
  const reserved = aggregate._sum.reservedQuantity ?? new Prisma.Decimal(0);
  return {
    inventory: rows.map((row) => ({
      ...withAvailability(row),
      lastMovementAt: row.stockMovements[0]?.createdAt ?? null,
    })),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      pages: Math.ceil(total / query.pageSize),
    },
    totals: totalsFor(quantity, reserved),
  };
}

function sumDecimals(values: Prisma.Decimal[]): Prisma.Decimal {
  return values.reduce(
    (sum, value) => sum.plus(value),
    new Prisma.Decimal(0),
  );
}

export async function inventoryByProduct(organizationId: string, productId: string) {
  const prisma = getPrismaClient();
  const product = await prisma.product.findFirst({
    where: { id: productId, organizationId },
    select: { id: true },
  });
  if (!product) throw new ApiError(404, "Product not found.");
  const where: Prisma.InventoryWhereInput = { organizationId, productId };
  const [rows, aggregate] = await Promise.all([
    prisma.inventory.findMany({
      where,
      include: inventoryInclude,
      orderBy: { warehouse: { name: "asc" } },
    }),
    prisma.inventory.aggregate({
      where,
      _sum: { quantity: true, reservedQuantity: true },
    }),
  ]);
  const quantity = aggregate._sum.quantity ?? new Prisma.Decimal(0);
  const reserved = aggregate._sum.reservedQuantity ?? new Prisma.Decimal(0);
  return {
    inventory: rows.map((row) => ({
      ...withAvailability(row),
      lastMovementAt: row.stockMovements[0]?.createdAt ?? null,
    })),
    totals: {
      onHand: decimalString(quantity),
      reserved: decimalString(reserved),
      available: decimalString(availableQuantity(quantity, reserved)),
    },
  };
}

export async function inventoryByWarehouse(
  organizationId: string,
  warehouseId: string,
  query: InventoryFilterQuery,
) {
  const warehouse = await getPrismaClient().warehouse.findFirst({
    where: { id: warehouseId, organizationId },
    select: { id: true },
  });
  if (!warehouse) throw new ApiError(404, "Warehouse not found.");
  const where = inventoryWhere(organizationId, { ...query, warehouseId });
  const prisma = getPrismaClient();
  const [rows, total, aggregate] = await Promise.all([
    prisma.inventory.findMany({
      where,
      include: inventoryInclude,
      orderBy: { product: { name: query.sortOrder } },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.inventory.count({ where }),
    prisma.inventory.aggregate({
      where,
      _sum: { quantity: true, reservedQuantity: true },
    }),
  ]);
  const quantity = aggregate._sum.quantity ?? new Prisma.Decimal(0);
  const reserved = aggregate._sum.reservedQuantity ?? new Prisma.Decimal(0);
  return {
    inventory: rows.map((row) => ({
      ...withAvailability(row),
      lastMovementAt: row.stockMovements[0]?.createdAt ?? null,
    })),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      pages: Math.ceil(total / query.pageSize),
    },
    totals: {
      onHand: decimalString(quantity),
      reserved: decimalString(reserved),
      available: decimalString(availableQuantity(quantity, reserved)),
    },
  };
}

async function lowStockInventory(
  organizationId: string,
  query: InventoryFilterQuery,
  status: "LOW_STOCK" | "OUT_OF_STOCK",
) {
  const rows = await getPrismaClient().inventory.findMany({
    where: inventoryWhere(organizationId, query),
    include: inventoryInclude,
  });
  const filtered = rows
    .map((row) => ({
      ...withAvailability(row),
      lastMovementAt: row.stockMovements[0]?.createdAt ?? null,
    }))
    .filter((row) => row.stockStatus === status)
    .sort((left, right) => {
      const comparison = new Prisma.Decimal(left.availableQuantity).comparedTo(right.availableQuantity);
      return comparison * (query.sortOrder === "asc" ? 1 : -1);
    });
  const page = paginate(filtered, query.page, query.pageSize);
  return { inventory: page.records, pagination: page.pagination };
}

export async function listLowStock(
  organizationId: string,
  query: InventoryFilterQuery,
) {
  return lowStockInventory(organizationId, query, "LOW_STOCK");
}

export async function listOutOfStock(
  organizationId: string,
  query: InventoryFilterQuery,
) {
  return lowStockInventory(organizationId, query, "OUT_OF_STOCK");
}

export async function inventorySummary(organizationId: string) {
  const rows = await getPrismaClient().inventory.findMany({
    where: { organizationId },
    select: {
      productId: true,
      quantity: true,
      reservedQuantity: true,
      product: { select: { costPrice: true, reorderLevel: true, status: true } },
      warehouse: { select: { id: true, name: true, code: true } },
    },
  });
  const onHand = sumDecimals(rows.map((row) => row.quantity));
  const reserved = sumDecimals(rows.map((row) => row.reservedQuantity));
  const available = sumDecimals(rows.map((row) =>
    availableQuantity(row.quantity, row.reservedQuantity),
  ));
  const valuation = rows.reduce(
    (sum, row) => sum.plus(row.quantity.times(row.product.costPrice)),
    new Prisma.Decimal(0),
  );
  const warehouseMap = new Map<string, {
    warehouseId: string;
    warehouseName: string;
    warehouseCode: string;
    records: number;
    onHand: Prisma.Decimal;
    reserved: Prisma.Decimal;
    available: Prisma.Decimal;
  }>();
  for (const row of rows) {
    const current = warehouseMap.get(row.warehouse.id) ?? {
      warehouseId: row.warehouse.id,
      warehouseName: row.warehouse.name,
      warehouseCode: row.warehouse.code,
      records: 0,
      onHand: new Prisma.Decimal(0),
      reserved: new Prisma.Decimal(0),
      available: new Prisma.Decimal(0),
    };
    current.records += 1;
    current.onHand = current.onHand.plus(row.quantity);
    current.reserved = current.reserved.plus(row.reservedQuantity);
    current.available = current.available.plus(
      availableQuantity(row.quantity, row.reservedQuantity),
    );
    warehouseMap.set(row.warehouse.id, current);
  }
  const productTotals = new Map<string, {
    quantity: Prisma.Decimal;
    reserved: Prisma.Decimal;
    reorderLevel: Prisma.Decimal;
  }>();
  for (const row of rows) {
    const total = productTotals.get(row.productId) ?? {
      quantity: new Prisma.Decimal(0),
      reserved: new Prisma.Decimal(0),
      reorderLevel: row.product.reorderLevel,
    };
    total.quantity = total.quantity.plus(row.quantity);
    total.reserved = total.reserved.plus(row.reservedQuantity);
    productTotals.set(row.productId, total);
  }
  const statuses = [...productTotals.values()].map((total) =>
    stockStatus(total.quantity, total.reserved, total.reorderLevel),
  );
  return {
    distinctProductsInStock: new Set(
      rows.filter((row) => row.quantity.greaterThan(0)).map((row) => row.productId),
    ).size,
    inventoryRecords: rows.length,
    totalOnHand: decimalString(onHand),
    totalReserved: decimalString(reserved),
    totalAvailable: decimalString(available),
    outOfStockProductCount: statuses.filter((value) => value === "OUT_OF_STOCK").length,
    lowStockProductCount: statuses.filter((value) => value === "LOW_STOCK").length,
    inventoryValue: valuation.toFixed(2),
    warehouses: [...warehouseMap.values()].map((value) => ({
      warehouseId: value.warehouseId,
      warehouseName: value.warehouseName,
      warehouseCode: value.warehouseCode,
      inventoryRecords: value.records,
      onHand: decimalString(value.onHand),
      reserved: decimalString(value.reserved),
      available: decimalString(value.available),
    })),
  };
}

export async function adjustInventory(
  organizationId: string,
  actorId: string,
  input: StockAdjustmentInput,
  idempotencyKey: string,
): Promise<InventoryAdjustmentResult> {
  const operation = "inventory.adjustment";
  const requestHash = adjustmentRequestHash(input);
  return getPrismaClient().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${organizationId}:${operation}:${idempotencyKey}`}, 0))`;
    const previous = await tx.idempotencyRecord.findUnique({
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
      const replay = inventoryAdjustmentResultSchema.safeParse(previous.response);
      if (!replay.success) {
        throw new Error("Stored inventory idempotency response is invalid.");
      }
      return replay.data;
    }

    const idempotencyRecordId = randomUUID();
    const adjustment = await applyInventoryAdjustment(tx, {
      organizationId,
      productId: input.productId,
      warehouseId: input.warehouseId,
      operation: input.operation,
      quantity: input.quantity,
      movementType: StockMovementType.ADJUSTMENT,
      referenceType: "MANUAL_ADJUSTMENT",
      referenceId: idempotencyRecordId,
      actorId,
    });
    const { inventory: updated, movement } = adjustment;
    const result: InventoryAdjustmentResult = {
      inventory: {
        id: updated.id,
        productId: input.productId,
        warehouseId: input.warehouseId,
        quantity: updated.quantity.toFixed(3),
        reservedQuantity: updated.reservedQuantity.toFixed(3),
        availableQuantity: decimalString(
          availableQuantity(updated.quantity, updated.reservedQuantity),
        ),
      },
      movement: {
        id: movement.id,
        type: movement.type,
        quantity: movement.quantity.toFixed(3),
        quantityBefore: movement.quantityBefore.toFixed(3),
        quantityAfter: movement.quantityAfter.toFixed(3),
        reason: input.reason,
        createdAt: movement.createdAt.toISOString(),
      },
    };
    await tx.idempotencyRecord.create({
      data: {
        id: idempotencyRecordId,
        organizationId,
        operation,
        key: idempotencyKey,
        requestHash,
        entityType: "StockMovement",
        entityId: movement.id,
        status: "COMPLETED",
        response: {
          inventory: result.inventory,
          movement: result.movement,
        },
      },
    });
    await tx.auditLog.create({
      data: {
        organizationId,
        userId: actorId,
        action: "inventory.adjustment",
        permissionKey: "stock:adjust",
        result: "SUCCESS",
        details: {
          operation: input.operation,
          reason: input.reason,
          productId: input.productId,
          warehouseId: input.warehouseId,
          movementId: movement.id,
          quantityBefore: result.movement.quantityBefore,
          quantityAfter: result.movement.quantityAfter,
        },
      },
    });
    return result;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}

export async function listStockMovements(
  organizationId: string,
  query: InventoryMovementQuery,
) {
  const where: Prisma.StockMovementWhereInput = { organizationId };
  if (query.productId) where.productId = query.productId;
  if (query.warehouseId) where.warehouseId = query.warehouseId;
  if (query.type) where.type = query.type;
  if (query.from || query.to) {
    where.createdAt = {
      ...(query.from ? { gte: new Date(query.from) } : {}),
      ...(query.to ? { lte: new Date(query.to) } : {}),
    };
  }
  if (query.reference) {
    where.OR = [
      { referenceType: { contains: query.reference, mode: "insensitive" } },
      { referenceId: { contains: query.reference, mode: "insensitive" } },
    ];
  }
  const prisma = getPrismaClient();
  const [movements, total] = await Promise.all([
    prisma.stockMovement.findMany({
      where,
      include: {
        product: { select: { id: true, name: true, sku: true } },
        warehouse: { select: { id: true, name: true, code: true } },
      },
      orderBy: { createdAt: query.sortOrder },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.stockMovement.count({ where }),
  ]);
  const recordIds = movements.flatMap((movement) =>
    movement.referenceType === "MANUAL_ADJUSTMENT" && movement.referenceId
      ? [movement.referenceId]
      : [],
  );
  const idempotencyRecords = recordIds.length
    ? await prisma.idempotencyRecord.findMany({
      where: {
        organizationId,
        operation: "inventory.adjustment",
        id: { in: recordIds },
      },
      select: { id: true, response: true },
    })
    : [];
  const reasons = new Map(
    idempotencyRecords.flatMap((record) => {
      const parsed = inventoryAdjustmentResultSchema.safeParse(record.response);
      return parsed.success
        ? [[record.id, parsed.data.movement.reason] as const]
        : [];
    }),
  );
  return {
    movements: movements.map((movement) => ({
      ...movement,
      reason: movement.referenceId
        ? reasons.get(movement.referenceId) ?? null
        : null,
    })),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      pages: Math.ceil(total / query.pageSize),
    },
  };
}

export async function getStockMovement(organizationId: string, movementId: string) {
  const movement = await getPrismaClient().stockMovement.findFirst({
    where: { organizationId, id: movementId },
    include: {
      product: { select: { id: true, name: true, sku: true } },
      warehouse: { select: { id: true, name: true, code: true } },
      performedBy: { select: { id: true, name: true } },
    },
  });
  if (!movement) return null;
  const record = movement.referenceId
    ? await getPrismaClient().idempotencyRecord.findFirst({
      where: {
        organizationId,
        id: movement.referenceId,
        entityType: "StockMovement",
        entityId: movement.id,
      },
      select: { response: true },
    })
    : null;
  const response = record?.response;
  const reason =
    response && typeof response === "object" && "movement" in response &&
    response.movement && typeof response.movement === "object" &&
    "reason" in response.movement && typeof response.movement.reason === "string"
      ? response.movement.reason
      : null;
  return { ...movement, reason };
}