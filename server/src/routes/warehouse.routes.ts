import { Router } from "express";
import {
  createBin,
  createWarehouse,
  deleteBin,
  deleteWarehouse,
  listBins,
  listStockBalances,
  listStockLedger,
  listWarehouses,
  updateWarehouse,
} from "../controllers/warehouse.controller";
import { authenticate, requireTenantUser } from "../middleware/auth";
import { requirePermission } from "../middleware/permissions";

const router = Router();

// Stock views (declare before /:warehouseId)
router.get(
  "/stock-balances",
  authenticate,
  requireTenantUser,
  requirePermission("stock:read"),
  listStockBalances,
);
router.get(
  "/stock-ledger",
  authenticate,
  requireTenantUser,
  requirePermission("stock:read"),
  listStockLedger,
);

// Warehouses
router.get(
  "/",
  authenticate,
  requireTenantUser,
  requirePermission("warehouse:read"),
  listWarehouses,
);
router.post(
  "/",
  authenticate,
  requireTenantUser,
  requirePermission("warehouse:manage"),
  createWarehouse,
);
router.patch(
  "/:warehouseId",
  authenticate,
  requireTenantUser,
  requirePermission("warehouse:manage"),
  updateWarehouse,
);
router.delete(
  "/:warehouseId",
  authenticate,
  requireTenantUser,
  requirePermission("warehouse:manage"),
  deleteWarehouse,
);

// Bins
router.get(
  "/:warehouseId/bins",
  authenticate,
  requireTenantUser,
  requirePermission("warehouse:read"),
  listBins,
);
router.post(
  "/:warehouseId/bins",
  authenticate,
  requireTenantUser,
  requirePermission("warehouse:manage"),
  createBin,
);
router.delete(
  "/bins/:binId",
  authenticate,
  requireTenantUser,
  requirePermission("warehouse:manage"),
  deleteBin,
);

export default router;
