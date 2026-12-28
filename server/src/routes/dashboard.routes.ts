import { Router } from "express";
import { getDashboardSummary } from "../controllers/dashboard.controller";
import { authenticate, requireTenantUser } from "../middleware/auth";

const router = Router();

router.get("/summary", authenticate, requireTenantUser, getDashboardSummary);

export default router;
