import { Router } from "express";
import { dashboardController } from "../controllers/dashboard.controller";
import { authenticate } from "../middleware/authenticate";
import { requirePermission } from "../middleware/authorize";

const router = Router({ mergeParams: true });
router.use(authenticate);
router.get(
  "/",
  requirePermission("report:read"),
  requirePermission("valuation:read"),
  dashboardController.get,
);

export default router;
