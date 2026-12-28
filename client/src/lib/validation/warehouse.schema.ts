import { z } from "zod";

export const warehouseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Warehouse name must be at least 2 characters")
    .max(100, "Warehouse name is too long"),
  code: z.string().trim().max(20, "Code is too long").optional().or(z.literal("")),
  address: z.string().trim().max(250, "Address is too long").optional().or(z.literal("")),
  status: z.enum(["ACTIVE", "INACTIVE"]),
});

export const binSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Bin code is required")
    .max(40, "Bin code is too long"),
  description: z.string().trim().max(150).optional().or(z.literal("")),
});

export type WarehouseFormData = z.infer<typeof warehouseSchema>;
export type BinFormData = z.infer<typeof binSchema>;
