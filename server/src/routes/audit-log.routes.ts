import { Router } from "express";
import { auditLogController } from "../controllers/audit-log.controller";
import { authenticate } from "../middleware/authenticate";
import { requirePermission } from "../middleware/authorize";
import { validateQuery } from "../middleware/validate";
import { auditLogQuerySchema } from "../validators/reporting.validator";

const router = Router({ mergeParams: true });
router.use(authenticate);
router.get(
  "/",
  requirePermission("audit:read"),
  validateQuery(auditLogQuerySchema),
  auditLogController.list,
);

export default router;
