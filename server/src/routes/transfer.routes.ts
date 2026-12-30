import { Router } from "express";
import {
  approveTransfer,
  createTransfer,
  dispatchTransfer,
  listTransfers,
  receiveTransfer,
} from "../controllers/transfer.controller";
import { authenticate, requireTenantUser } from "../middleware/auth";
import { requirePermission } from "../middleware/permissions";

const router = Router();

router.get("/", authenticate, requireTenantUser, requirePermission("transfer:read"), listTransfers);
router.post("/", authenticate, requireTenantUser, requirePermission("transfer:create"), createTransfer);
router.post("/:transferId/approve", authenticate, requireTenantUser, requirePermission("transfer:approve"), approveTransfer);
router.post("/:transferId/dispatch", authenticate, requireTenantUser, requirePermission("transfer:dispatch"), dispatchTransfer);
router.post("/:transferId/receive", authenticate, requireTenantUser, requirePermission("transfer:receive"), receiveTransfer);

export default router;
