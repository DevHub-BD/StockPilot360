import { Router } from "express";
import { purchaseController } from "../controllers/purchase.controller";
import { authenticate } from "../middleware/authenticate";
import { requirePermission } from "../middleware/authorize";
import { validateBody, validateQuery } from "../middleware/validate";
import {
  addPurchaseItemSchema,
  createPurchaseSchema,
  purchaseListQuerySchema,
  receivePurchaseSchema,
  updatePurchaseItemSchema,
  updatePurchaseSchema,
} from "../validators/purchase.validator";

const router = Router({ mergeParams: true });
router.use(authenticate);

router.post(
  "/",
  requirePermission("purchase_order:create"),
  validateBody(createPurchaseSchema),
  purchaseController.create,
);
router.get(
  "/",
  requirePermission("supplier:read"),
  validateQuery(purchaseListQuerySchema),
  purchaseController.list,
);
router.get(
  "/:purchaseId",
  requirePermission("supplier:read"),
  purchaseController.get,
);
router.patch(
  "/:purchaseId",
  requirePermission("purchase_order:create"),
  validateBody(updatePurchaseSchema),
  purchaseController.update,
);
router.post(
  "/:purchaseId/items",
  requirePermission("purchase_order:create"),
  validateBody(addPurchaseItemSchema),
  purchaseController.addItem,
);
router.patch(
  "/:purchaseId/items/:itemId",
  requirePermission("purchase_order:create"),
  validateBody(updatePurchaseItemSchema),
  purchaseController.updateItem,
);
router.delete(
  "/:purchaseId/items/:itemId",
  requirePermission("purchase_order:create"),
  purchaseController.removeItem,
);
router.post(
  "/:purchaseId/confirm",
  requirePermission("purchase_order:approve"),
  purchaseController.confirm,
);
router.post(
  "/:purchaseId/cancel",
  requirePermission("purchase_order:approve"),
  purchaseController.cancel,
);
router.post(
  "/:purchaseId/receipts",
  requirePermission("grn:create"),
  validateBody(receivePurchaseSchema),
  purchaseController.receive,
);
router.get(
  "/:purchaseId/receipts",
  requirePermission("supplier:read"),
  purchaseController.receipts,
);
router.get(
  "/:purchaseId/receipts/:receiptId",
  requirePermission("supplier:read"),
  purchaseController.receipt,
);

export default router;