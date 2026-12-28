{}
import { Router } from "express";
import { z } from "zod";
import { categoryController } from "../controllers/category.controller";
import { authenticate } from "../middleware/authenticate";
import { requirePermission } from "../middleware/authorize";
import { validateBody, validateQuery } from "../middleware/validate";

const createSchema = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).optional(),
  parentId: z.string().trim().min(1).optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]).optional(),
}).strict();
const updateSchema = createSchema.partial();
const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(160).optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]).optional(),
}).strict();

const router = Router();
router.use(authenticate);
router.post("/", requirePermission("product:create"), validateBody(createSchema), categoryController.create);
router.get("/", requirePermission("product:read"), validateQuery(listSchema), categoryController.list);
router.get("/:categoryId", requirePermission("product:read"), categoryController.get);
router.patch("/:categoryId", requirePermission("product:update"), validateBody(updateSchema.refine((value) => Object.keys(value).length > 0, "At least one field is required.")), categoryController.update);
router.delete("/:categoryId", requirePermission("product:delete"), categoryController.remove);
export default router;