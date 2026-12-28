import { Router } from "express";
import {
  approvePurchaseOrder,
  createPurchaseOrder,
  createSupplier,
  createSupplierPayment,
  deleteSupplier,
  listGrns,
  listPurchaseOrders,
  listSupplierPayments,
  listSuppliers,
  receiveGrn,
  updateSupplier,
} from "../controllers/procurement.controller";
import { authenticate, requireTenantUser } from "../middleware/auth";
import { requirePermission } from "../middleware/permissions";

const router = Router();

// Suppliers
router.get("/suppliers", authenticate, requireTenantUser, requirePermission("supplier:read"), listSuppliers);
router.post("/suppliers", authenticate, requireTenantUser, requirePermission("supplier:manage"), createSupplier);
router.patch("/suppliers/:supplierId", authenticate, requireTenantUser, requirePermission("supplier:manage"), updateSupplier);
router.delete("/suppliers/:supplierId", authenticate, requireTenantUser, requirePermission("supplier:manage"), deleteSupplier);

// Purchase Orders
router.get("/purchase-orders", authenticate, requireTenantUser, requirePermission("purchase_order:read"), listPurchaseOrders);
router.post("/purchase-orders", authenticate, requireTenantUser, requirePermission("purchase_order:create"), createPurchaseOrder);
router.post("/purchase-orders/:poId/approve", authenticate, requireTenantUser, requirePermission("purchase_order:approve"), approvePurchaseOrder);

// GRN
router.get("/grns", authenticate, requireTenantUser, requirePermission("purchase_order:read"), listGrns);
router.post("/grns", authenticate, requireTenantUser, requirePermission("grn:create"), receiveGrn);

// Supplier Payments
router.get("/payments", authenticate, requireTenantUser, requirePermission("supplier:read"), listSupplierPayments);
router.post("/payments", authenticate, requireTenantUser, requirePermission("supplier_payment:create"), createSupplierPayment);

export default router;
