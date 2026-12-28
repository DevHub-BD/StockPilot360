import { Router } from "express";
import { getFinanceSummary } from "../controllers/finance.controller";
import { authenticate, requireTenantUser } from "../middleware/auth";
import { requirePermission } from "../middleware/permissions";

const router = Router();

router.get(
  "/summary",
  authenticate,
  requireTenantUser,
  requirePermission("finance:read"),
  getFinanceSummary,
);

export default router;
