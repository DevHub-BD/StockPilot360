import { Router } from "express";
import { z } from "zod";
import { supplierController } from "../controllers/supplier.controller";
import { authenticate } from "../middleware/authenticate";
import { requirePermission } from "../middleware/authorize";
import { validateBody, validateQuery } from "../middleware/validate";

const createSchema = z.object({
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
router.post("/", requirePermission("supplier:manage"), validateBody(createSchema), supplierController.create);
router.get("/", requirePermission("supplier:read"), validateQuery(listSchema), supplierController.list);
router.get("/:supplierId", requirePermission("supplier:read"), supplierController.get);
router.patch("/:supplierId", requirePermission("supplier:manage"), validateBody(updateSchema.refine((value) => Object.keys(value).length > 0, "At least one field is required.")), supplierController.update);
export default router;