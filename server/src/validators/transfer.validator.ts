import { z } from "zod";
import { StockTransferStatus } from "../generated/prisma/enums";

const quantityInput = z.union([
  z.number().finite().positive().max(99_999_999_999.999)
    .refine((value) => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-8),
  z.string().trim().regex(/^(?=.*[1-9])\d{1,11}(?:\.\d{1,3})?$/),
]);

const transferItemSchema = z.object({
  productId: z.string().trim().min(1).max(100),
  quantity: quantityInput,
}).strict();

export const createTransferSchema = z.object({
  sourceWarehouseId: z.string().trim().min(1).max(100),
  destinationWarehouseId: z.string().trim().min(1).max(100),
  transferNumber: z.string().trim().min(1).max(100),
  items: z.array(transferItemSchema).min(1).max(500),
}).strict().refine(
  ({ sourceWarehouseId, destinationWarehouseId }) =>
    sourceWarehouseId !== destinationWarehouseId,
  {
    message: "Source and destination warehouses must be different.",
    path: ["destinationWarehouseId"],
  },
).refine(
  ({ items }) => new Set(items.map((item) => item.productId)).size === items.length,
  { message: "A product may appear only once per transfer.", path: ["items"] },
);

export const updateTransferSchema = z.object({
  sourceWarehouseId: z.string().trim().min(1).max(100).optional(),
  destinationWarehouseId: z.string().trim().min(1).max(100).optional(),
  transferNumber: z.string().trim().min(1).max(100).optional(),
}).strict().refine(
  (body) => Object.keys(body).length > 0,
  "At least one transfer field must be provided.",
).refine(
  ({ sourceWarehouseId, destinationWarehouseId }) =>
    sourceWarehouseId === undefined ||
    destinationWarehouseId === undefined ||
    sourceWarehouseId !== destinationWarehouseId,
  {
    message: "Source and destination warehouses must be different.",
    path: ["destinationWarehouseId"],
  },
);

export const addTransferItemSchema = transferItemSchema;

export const updateTransferItemSchema = z.object({
  quantity: quantityInput,
}).strict();

export const transferReceiptSchema = z.preprocess(
  (body) => body === undefined ? {} : body,
  z.object({
    items: z.array(z.object({
      transferItemId: z.string().trim().min(1).max(100),
      quantity: quantityInput,
    }).strict()).min(1).max(500).optional(),
  }).strict().refine(
    ({ items }) => !items ||
      new Set(items.map((item) => item.transferItemId)).size === items.length,
    { message: "A transfer item may appear only once per receipt.", path: ["items"] },
  ),
);

export const emptyTransferActionSchema = z.preprocess(
  (body) => body === undefined ? {} : body,
  z.object({}).strict(),
);

export const transferListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(160).optional(),
  status: z.nativeEnum(StockTransferStatus).optional(),
  sourceWarehouseId: z.string().trim().min(1).optional(),
  destinationWarehouseId: z.string().trim().min(1).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  sortBy: z.enum(["createdAt", "transferNumber"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
}).strict().refine(
  ({ from, to }) => !from || !to || from <= to,
  { message: "from must be earlier than or equal to to.", path: ["from"] },
);

export const transferDispatchResultSchema = z.object({
  transferId: z.string(),
  status: z.literal(StockTransferStatus.DISPATCHED),
  dispatchedAt: z.string().datetime(),
  movements: z.array(z.object({
    id: z.string(),
    productId: z.string(),
    quantity: z.string(),
    quantityBefore: z.string(),
    quantityAfter: z.string(),
  })),
});

export const transferReceiptResultSchema = z.object({
  transferId: z.string(),
  status: z.enum([StockTransferStatus.DISPATCHED, StockTransferStatus.RECEIVED]),
  receivedAt: z.string().datetime(),
  items: z.array(z.object({
    transferItemId: z.string(),
    productId: z.string(),
    quantity: z.string(),
    movementId: z.string(),
    onHandQuantity: z.string(),
  })),
});

export type CreateTransferInput = z.infer<typeof createTransferSchema>;
export type UpdateTransferInput = z.infer<typeof updateTransferSchema>;
export type TransferItemInput = z.infer<typeof transferItemSchema>;
export type TransferListQuery = z.infer<typeof transferListQuerySchema>;
export type TransferReceiptInput = z.infer<typeof transferReceiptSchema>;
