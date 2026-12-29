import { Router } from "express";
import { transferController } from "../controllers/transfer.controller";
import { authenticate } from "../middleware/authenticate";
import { requirePermission } from "../middleware/authorize";
import { validateBody, validateQuery } from "../middleware/validate";
import {
  addTransferItemSchema,
  createTransferSchema,
  emptyTransferActionSchema,
  transferListQuerySchema,
  transferReceiptSchema,
  updateTransferItemSchema,
  updateTransferSchema,
} from "../validators/transfer.validator";

const router = Router({ mergeParams: true });
router.use(authenticate);

router.post(
  "/",
  requirePermission("transfer:create"),
  validateBody(createTransferSchema),
  transferController.create,
);
router.get(
  "/",
  requirePermission("stock:read"),
  validateQuery(transferListQuerySchema),
  transferController.list,
);
router.get(
  "/:transferId",
  requirePermission("stock:read"),
  transferController.get,
);
router.patch(
  "/:transferId",
  requirePermission("transfer:create"),
  validateBody(updateTransferSchema),
  transferController.update,
);
router.post(
  "/:transferId/items",
  requirePermission("transfer:create"),
  validateBody(addTransferItemSchema),
  transferController.addItem,
);
router.patch(
  "/:transferId/items/:itemId",
  requirePermission("transfer:create"),
  validateBody(updateTransferItemSchema),
  transferController.updateItem,
);
router.delete(
  "/:transferId/items/:itemId",
  requirePermission("transfer:create"),
  transferController.removeItem,
);
router.post(
  "/:transferId/confirm",
  requirePermission("transfer:approve"),
  transferController.confirm,
);
router.post(
  "/:transferId/dispatch",
  requirePermission("transfer:dispatch"),
  validateBody(emptyTransferActionSchema),
  transferController.dispatch,
);
router.post(
  "/:transferId/receive",
  requirePermission("transfer:receive"),
  validateBody(transferReceiptSchema),
  transferController.receive,
);
router.post(
  "/:transferId/cancel",
  requirePermission("transfer:approve"),
  transferController.cancel,
);

export default router;
