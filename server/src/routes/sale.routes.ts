import { Router } from "express";
import { saleController } from "../controllers/sale.controller";
import { authenticate } from "../middleware/authenticate";
import { requirePermission } from "../middleware/authorize";
import { validateBody, validateQuery } from "../middleware/validate";
import {
  addSaleItemSchema,
  createSaleSchema,
  fulfillSaleSchema,
  saleListQuerySchema,
  updateSaleItemSchema,
  updateSaleSchema,
} from "../validators/sale.validator";

const router = Router({ mergeParams: true });
router.use(authenticate);

router.post(
  "/",
  requirePermission("sales_order:create"),
  validateBody(createSaleSchema),
  saleController.create,
);
router.get(
  "/",
  requirePermission("sales_order:read"),
  validateQuery(saleListQuerySchema),
  saleController.list,
);
router.get(
  "/summary",
  requirePermission("sales_order:read"),
  saleController.summary,
);
router.get(
  "/:saleId",
  requirePermission("sales_order:read"),
  saleController.get,
);
router.patch(
  "/:saleId",
  requirePermission("sales_order:update"),
  validateBody(updateSaleSchema),
  saleController.update,
);
router.post(
  "/:saleId/items",
  requirePermission("sales_order:create"),
  validateBody(addSaleItemSchema),
  saleController.addItem,
);
router.patch(
  "/:saleId/items/:itemId",
  requirePermission("sales_order:update"),
  validateBody(updateSaleItemSchema),
  saleController.updateItem,
);
router.delete(
  "/:saleId/items/:itemId",
  requirePermission("sales_order:update"),
  saleController.removeItem,
);
router.post(
  "/:saleId/confirm",
  requirePermission("sales_order:update"),
  saleController.confirm,
);
router.post(
  "/:saleId/fulfill",
  requirePermission("sales_order:update"),
  validateBody(fulfillSaleSchema),
  saleController.fulfill,
);
router.post(
  "/:saleId/cancel",
  requirePermission("sales_order:update"),
  saleController.cancel,
);

export default router;