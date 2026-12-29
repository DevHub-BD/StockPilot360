import { z } from "zod";
import { PurchaseStatus } from "../generated/prisma/enums";

const quantityInput = z.union([
  z.number().finite().positive().max(99_999_999_999.999)
    .refine((value) => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-8),
  z.string().trim().regex(/^(?=.*[1-9])\d{1,11}(?:\.\d{1,3})?$/),
]);

const moneyInput = z.union([
  z.number().finite().nonnegative().max(999_999_999_999.99)
    .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-8),
  z.string().trim().regex(/^\d{1,12}(?:\.\d{1,2})?$/),
]);

const purchaseItemSchema = z.object({
  productId: z.string().trim().min(1).max(100),
  quantity: quantityInput,
  unitCost: moneyInput,
}).strict();

export const createPurchaseSchema = z.object({
  supplierId: z.string().trim().min(1).max(100),
  warehouseId: z.string().trim().min(1).max(100),
  orderNumber: z.string().trim().min(1).max(100),
  taxAmount: moneyInput.optional(),
  items: z.array(purchaseItemSchema).min(1).max(500),
}).strict().refine(
  ({ items }) => new Set(items.map((item) => item.productId)).size === items.length,
  { message: "A product may appear only once per purchase.", path: ["items"] },
);

export const updatePurchaseSchema = z.object({
  supplierId: z.string().trim().min(1).max(100).optional(),
  warehouseId: z.string().trim().min(1).max(100).optional(),
  orderNumber: z.string().trim().min(1).max(100).optional(),
  taxAmount: moneyInput.optional(),
}).strict().refine(
  (body) => Object.keys(body).length > 0,
  "At least one purchase field must be provided.",
);

export const addPurchaseItemSchema = purchaseItemSchema;

export const updatePurchaseItemSchema = z.object({
  quantity: quantityInput.optional(),
  unitCost: moneyInput.optional(),
}).strict().refine(
  (body) => Object.keys(body).length > 0,
  "At least one item field must be provided.",
);

export const receivePurchaseSchema = z.object({
  items: z.array(z.object({
    purchaseItemId: z.string().trim().min(1).max(100),
    quantity: quantityInput,
  }).strict()).min(1).max(500).optional(),
}).strict().refine(
  ({ items }) => !items || new Set(items.map((item) => item.purchaseItemId)).size === items.length,
  { message: "A purchase item may appear only once per receipt.", path: ["items"] },
);

export const purchaseListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(160).optional(),
  status: z.nativeEnum(PurchaseStatus).optional(),
  supplierId: z.string().trim().min(1).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  sortBy: z.enum(["createdAt", "orderNumber", "totalAmount"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
}).strict().refine(
  ({ from, to }) => !from || !to || from <= to,
  { message: "from must be earlier than or equal to to.", path: ["from"] },
);

export const purchaseReceiptResultSchema = z.object({
  receipt: z.object({
    id: z.string(),
    purchaseId: z.string(),
    receivedAt: z.string().datetime(),
    items: z.array(z.object({
      purchaseItemId: z.string(),
      productId: z.string(),
      quantity: z.string(),
      movementId: z.string(),
      onHandQuantity: z.string(),
    })),
  }),
  purchaseStatus: z.nativeEnum(PurchaseStatus),
});

export type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>;
export type UpdatePurchaseInput = z.infer<typeof updatePurchaseSchema>;
export type PurchaseItemInput = z.infer<typeof purchaseItemSchema>;
export type UpdatePurchaseItemInput = z.infer<typeof updatePurchaseItemSchema>;
export type ReceivePurchaseInput = z.infer<typeof receivePurchaseSchema>;
export type PurchaseListQuery = z.infer<typeof purchaseListQuerySchema>;
