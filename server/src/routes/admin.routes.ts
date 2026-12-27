import { Router } from "express";
import {
  listOrganizations,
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
router.patch(
  "/organizations/:organizationId/status",
  authenticate,
  requirePermission("platform:suspend"),
  updateOrganizationStatus,
);

export default router;
