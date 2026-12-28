import { Router } from "express";
import { z } from "zod";
import { warehouseController } from "../controllers/warehouse.controller";
import { authenticate } from "../middleware/authenticate";
import { requirePermission } from "../middleware/authorize";
import { validateBody, validateQuery } from "../middleware/validate";

const createSchema = z.object({
  code: z.string().trim().min(1).max(50),
  name: z.string().trim().min(1).max(160),
  address: z.string().trim().max(2000).optional(),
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
router.post("/", requirePermission("warehouse:manage"), validateBody(createSchema), warehouseController.create);
router.get("/", requirePermission("warehouse:read"), validateQuery(listSchema), warehouseController.list);
router.get("/:warehouseId", requirePermission("warehouse:read"), warehouseController.get);
router.patch("/:warehouseId", requirePermission("warehouse:manage"), validateBody(updateSchema.refine((value) => Object.keys(value).length > 0, "At least one field is required.")), warehouseController.update);
export default router;