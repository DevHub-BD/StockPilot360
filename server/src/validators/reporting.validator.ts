import { z } from "zod";

const dateRangeFields = {
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
};

function validDateRange<T extends { from?: string; to?: string }>(schema: z.ZodType<T>) {
  return schema.refine(
    ({ from, to }) => !from || !to || from <= to,
    { message: "from must be earlier than or equal to to.", path: ["from"] },
  );
}

export const salesReportQuerySchema = validDateRange(z.object({
  ...dateRangeFields,
  period: z.enum(["day", "week", "month"]).default("day"),
}).strict());

export const purchasesReportQuerySchema = validDateRange(z.object({
  ...dateRangeFields,
}).strict());

export const inventoryReportQuerySchema = validDateRange(z.object({
  ...dateRangeFields,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  warehouseId: z.string().trim().min(1).optional(),
  categoryId: z.string().trim().min(1).optional(),
}).strict());

export const transfersReportQuerySchema = validDateRange(z.object({
  ...dateRangeFields,
}).strict());

export const financialReportQuerySchema = validDateRange(z.object({
  ...dateRangeFields,
}).strict());

export const auditLogQuerySchema = validDateRange(z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  action: z.string().trim().min(1).max(160).optional(),
  userId: z.string().trim().min(1).max(100).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
}).strict());

export type SalesReportQuery = z.infer<typeof salesReportQuerySchema>;
export type PurchasesReportQuery = z.infer<typeof purchasesReportQuerySchema>;
export type InventoryReportQuery = z.infer<typeof inventoryReportQuerySchema>;
export type TransfersReportQuery = z.infer<typeof transfersReportQuerySchema>;
export type FinancialReportQuery = z.infer<typeof financialReportQuerySchema>;
export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;
