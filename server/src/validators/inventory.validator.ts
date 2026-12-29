import { z } from "zod";
import { StockMovementType } from "../generated/prisma/enums";

const decimalInput = z.union([
  z.number().finite().min(0).max(99_999_999_999.999)
    .refine((value) => Number.isInteger(value * 1000)),
  z.string().trim().regex(/^\d{1,11}(?:\.\d{1,3})?$/),
]);

export const inventoryListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(160).optional(),
  warehouseId: z.string().trim().min(1).optional(),
  categoryId: z.string().trim().min(1).optional(),
  status: z.enum(["OUT_OF_STOCK", "LOW_STOCK", "IN_STOCK"]).optional(),
  sortBy: z.enum([
    "updatedAt",
    "quantity",
    "availableQuantity",
    "productName",
    "sku",
    "warehouseName",
  ]).default("updatedAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
}).strict();

export const inventoryFilterQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  warehouseId: z.string().trim().min(1).optional(),
  categoryId: z.string().trim().min(1).optional(),
  sortOrder: z.enum(["asc", "desc"]).default("asc"),
}).strict();

export const inventoryMovementQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  productId: z.string().trim().min(1).optional(),
  warehouseId: z.string().trim().min(1).optional(),
  type: z.nativeEnum(StockMovementType).optional(),
  reference: z.string().trim().max(160).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
}).strict().refine(
  ({ from, to }) => !from || !to || from <= to,
  { message: "from must be earlier than or equal to to.", path: ["from"] },
);

export const stockAdjustmentSchema = z.object({
  productId: z.string().trim().min(1),
  warehouseId: z.string().trim().min(1),
  operation: z.enum(["INCREASE", "DECREASE", "SET"]),
  quantity: decimalInput,
  reason: z.string().trim().min(1).max(500),
}).strict().refine(
  ({ operation, quantity }) =>
    operation === "SET" || Number(quantity) > 0,
  { message: "Adjustment quantity must be positive.", path: ["quantity"] },
);

export const inventoryAdjustmentResultSchema = z.object({
  inventory: z.object({
    id: z.string(),
    productId: z.string(),
    warehouseId: z.string(),
    quantity: z.string(),
    reservedQuantity: z.string(),
    availableQuantity: z.string(),
  }),
  movement: z.object({
    id: z.string(),
    type: z.nativeEnum(StockMovementType),
    quantity: z.string(),
    quantityBefore: z.string(),
    quantityAfter: z.string(),
    reason: z.string(),
    createdAt: z.string().datetime(),
  }),
});

export type InventoryListQuery = z.infer<typeof inventoryListQuerySchema>;
export type InventoryFilterQuery = z.infer<typeof inventoryFilterQuerySchema>;
export type InventoryMovementQuery = z.infer<typeof inventoryMovementQuerySchema>;
export type StockAdjustmentInput = z.infer<typeof stockAdjustmentSchema>;
