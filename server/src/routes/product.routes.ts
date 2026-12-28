import { Router } from "express";
import { z } from "zod";
import { productController } from "../controllers/product.controller";
import { authenticate } from "../middleware/authenticate";
import { requirePermission } from "../middleware/authorize";
import { validateBody, validateQuery } from "../middleware/validate";

const createSchema = z.object({
  sku: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).optional(),
  categoryId: z.string().trim().min(1).optional(),
  costPrice: z.union([z.number(), z.string()]).optional(),
  sellingPrice: z.union([z.number(), z.string()]),
  reorderLevel: z.union([z.number(), z.string()]).optional(),
}).strict();
const updateSchema = createSchema.partial();
const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(160).optional(),
  categoryId: z.string().trim().min(1).optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]).optional(),
}).strict();

const router = Router();
router.use(authenticate);
router.post("/", requirePermission("product:create"), validateBody(createSchema), productController.create);
router.get("/", requirePermission("product:read"), validateQuery(listSchema), productController.list);
router.get("/:productId", requirePermission("product:read"), productController.get);
router.patch("/:productId", requirePermission("product:update"), validateBody(updateSchema.refine((value) => Object.keys(value).length > 0, "At least one field is required.")), productController.update);
router.delete("/:productId", requirePermission("product:delete"), productController.archive);
export default router;