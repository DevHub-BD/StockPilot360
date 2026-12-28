import { Router } from "express";
import { z } from "zod";
import { customerController } from "../controllers/customer.controller";
import { authenticate } from "../middleware/authenticate";
import { requirePermission } from "../middleware/authorize";
import { validateBody, validateQuery } from "../middleware/validate";

const createSchema = z.object({
  code: z.string().trim().min(1).max(50),
  name: z.string().trim().min(1).max(160),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().max(40).optional(),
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
router.post("/", requirePermission("sales_order:create"), validateBody(createSchema), customerController.create);
router.get("/", requirePermission("sales_order:read"), validateQuery(listSchema), customerController.list);
router.get("/:customerId", requirePermission("sales_order:read"), customerController.get);
router.patch("/:customerId", requirePermission("sales_order:update"), validateBody(updateSchema.refine((value) => Object.keys(value).length > 0, "At least one field is required.")), customerController.update);
export default router;
