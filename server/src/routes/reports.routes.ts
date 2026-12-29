import { Router } from "express";
import { getReportsSummary } from "../controllers/reports.controller";
import { authenticate, requireTenantUser } from "../middleware/auth";
import { requirePermission } from "../middleware/permissions";

const router = Router();

router.get(
  "/summary",
  authenticate,
  requireTenantUser,
  requirePermission("report:read"),
  getReportsSummary,
);

export default router;
