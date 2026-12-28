import { Router } from "express";
import {
  cancelSalesOrder,
  createSalesOrder,
  dispatchSalesOrder,
  listSalesOrders,
  reserveSalesOrder,
} from "../controllers/sales.controller";
import { authenticate, requireTenantUser } from "../middleware/auth";
import { requirePermission } from "../middleware/permissions";

const router = Router();

router.get("/", authenticate, requireTenantUser, requirePermission("sales_order:read"), listSalesOrders);
router.post("/", authenticate, requireTenantUser, requirePermission("sales_order:create"), createSalesOrder);
router.post("/:orderId/reserve", authenticate, requireTenantUser, requirePermission("reservation:manage"), reserveSalesOrder);
router.post("/:orderId/dispatch", authenticate, requireTenantUser, requirePermission("dispatch:create"), dispatchSalesOrder);
router.post("/:orderId/cancel", authenticate, requireTenantUser, requirePermission("sales_order:update"), cancelSalesOrder);

export default router;
