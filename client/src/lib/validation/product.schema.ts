import { z } from "zod";

export const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Category name must be at least 2 characters")
    .max(80, "Category name is too long"),
  parentId: z.string().trim().optional().or(z.literal("")),
});

export const productSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Product name must be at least 2 characters")
      .max(120, "Product name is too long"),
    sku: z
      .string()
      .trim()
      .toUpperCase()
      .min(2, "SKU must be at least 2 characters")
      .max(50, "SKU is too long")
      .regex(/^[A-Z0-9._-]+$/, "Use letters, numbers, hyphens, dots, or underscores"),
    barcode: z.string().trim().optional().or(z.literal("")),
    categoryId: z.string().trim().optional().or(z.literal("")),
    description: z.string().trim().optional().or(z.literal("")),
    unit: z.string().trim().min(1, "Unit is required").max(20, "Unit is too long"),
    buyPrice: z.coerce.number().min(0, "Buy price cannot be negative"),
    salePrice: z.coerce.number().min(0, "Sale price cannot be negative"),
    minStock: z.coerce.number().int().min(0, "Min stock cannot be negative"),
    maxStock: z.coerce.number().int().min(0, "Max stock cannot be negative"),
    status: z.enum(["ACTIVE", "INACTIVE"]),
  })
  .refine((d) => d.maxStock === 0 || d.maxStock >= d.minStock, {
    message: "Max stock must be greater than or equal to min stock",
    path: ["maxStock"],
  });

export type CategoryFormData = z.infer<typeof categorySchema>;
export type ProductFormData = z.infer<typeof productSchema>;
