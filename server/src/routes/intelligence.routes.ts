import { Router } from "express";
import { getIntelligenceSummary } from "../controllers/intelligence.controller";
import { authenticate, requireTenantUser } from "../middleware/auth";
import { requirePermission } from "../middleware/permissions";

const router = Router();

router.get(
  "/summary",
  authenticate,
  requireTenantUser,
  requirePermission("intelligence:read"),
  getIntelligenceSummary,
);

export default router;
