import { z } from "zod";
import { SaleStatus } from "../generated/prisma/enums";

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

const saleItemSchema = z.object({
  productId: z.string().trim().min(1).max(100),
  quantity: quantityInput,
  unitPrice: moneyInput,
}).strict();

export const createSaleSchema = z.object({
  customerId: z.string().trim().min(1).max(100).nullable().optional(),
  warehouseId: z.string().trim().min(1).max(100),
  saleNumber: z.string().trim().min(1).max(100),
  taxAmount: moneyInput.optional(),
  items: z.array(saleItemSchema).min(1).max(500),
}).strict().refine(
  ({ items }) => new Set(items.map((item) => item.productId)).size === items.length,
  { message: "A product may appear only once per sale.", path: ["items"] },
);

export const updateSaleSchema = z.object({
  customerId: z.string().trim().min(1).max(100).nullable().optional(),
  warehouseId: z.string().trim().min(1).max(100).optional(),
  saleNumber: z.string().trim().min(1).max(100).optional(),
  taxAmount: moneyInput.optional(),
}).strict().refine(
  (body) => Object.keys(body).length > 0,
  "At least one sale field must be provided.",
);

export const addSaleItemSchema = saleItemSchema;

export const updateSaleItemSchema = z.object({
  quantity: quantityInput.optional(),
  unitPrice: moneyInput.optional(),
}).strict().refine(
  (body) => Object.keys(body).length > 0,
  "At least one item field must be provided.",
);

export const fulfillSaleSchema = z.preprocess(
  (body) => body === undefined ? {} : body,
  z.object({}).strict(),
);

export const saleListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(160).optional(),
  status: z.nativeEnum(SaleStatus).optional(),
  customerId: z.string().trim().min(1).optional(),
  warehouseId: z.string().trim().min(1).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  sortBy: z.enum(["createdAt", "saleNumber", "totalAmount"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
}).strict().refine(
  ({ from, to }) => !from || !to || from <= to,
  { message: "from must be earlier than or equal to to.", path: ["from"] },
);

export const saleFulfillmentResultSchema = z.object({
  saleId: z.string(),
  status: z.literal(SaleStatus.FULFILLED),
  fulfilledAt: z.string().datetime(),
  movements: z.array(z.object({
    id: z.string(),
    productId: z.string(),
    quantity: z.string(),
    quantityBefore: z.string(),
    quantityAfter: z.string(),
  })),
});

export type CreateSaleInput = z.infer<typeof createSaleSchema>;
export type UpdateSaleInput = z.infer<typeof updateSaleSchema>;
export type SaleItemInput = z.infer<typeof saleItemSchema>;
export type UpdateSaleItemInput = z.infer<typeof updateSaleItemSchema>;
export type SaleListQuery = z.infer<typeof saleListQuerySchema>;
