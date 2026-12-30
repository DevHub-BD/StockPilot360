import { Router } from "express";
import {
  listOrganizations,
  listPlatformAuditLogs,
  updateOrganizationPlan,
  updateOrganizationStatus,
} from "../controllers/admin.controller";
import { authenticate } from "../middleware/auth";
import { requirePermission } from "../middleware/permissions";

const router = Router();

router.get(
  "/organizations",
  authenticate,
  requirePermission("platform:organisation_read"),
  listOrganizations,
);
router.get(
  "/audit",
  authenticate,
  requirePermission("platform:audit_read"),
  listPlatformAuditLogs,
);
router.patch(
  "/organizations/:organizationId/status",
  authenticate,
  requirePermission("platform:suspend"),
  updateOrganizationStatus,
);
router.patch(
  "/organizations/:organizationId/plan",
  authenticate,
  requirePermission("platform:plan_manage"),
  updateOrganizationPlan,
);

export default router;
