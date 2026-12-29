import { Router } from "express";
import { inventoryController } from "../controllers/inventory.controller";
import { authenticate } from "../middleware/authenticate";
import { requirePermission } from "../middleware/authorize";
import { validateBody, validateQuery } from "../middleware/validate";
import {
  inventoryFilterQuerySchema,
  inventoryListQuerySchema,
  inventoryMovementQuerySchema,
  stockAdjustmentSchema,
} from "../validators/inventory.validator";

const router = Router({ mergeParams: true });
router.use(authenticate);

router.get("/summary", requirePermission("stock:read"), inventoryController.summary);
router.get(
  "/product/:productId",
  requirePermission("stock:read"),
  inventoryController.product,
);
router.get(
  "/warehouse/:warehouseId",
  requirePermission("stock:read"),
  validateQuery(inventoryFilterQuerySchema),
  inventoryController.warehouse,
);
router.get(
  "/low-stock",
  requirePermission("stock:read"),
  validateQuery(inventoryFilterQuerySchema),
  inventoryController.lowStock,
);
router.get(
  "/out-of-stock",
  requirePermission("stock:read"),
  validateQuery(inventoryFilterQuerySchema),
  inventoryController.outOfStock,
);
router.post(
  "/adjustments",
  requirePermission("stock:adjust"),
  validateBody(stockAdjustmentSchema),
  inventoryController.adjust,
);
router.get(
  "/movements",
  requirePermission("stock:read"),
  validateQuery(inventoryMovementQuerySchema),
  inventoryController.movements,
);
router.get(
  "/movements/:movementId",
  requirePermission("stock:read"),
  inventoryController.movement,
);
router.get(
  "/",
  requirePermission("stock:read"),
  validateQuery(inventoryListQuerySchema),
  inventoryController.list,
);

export default router;