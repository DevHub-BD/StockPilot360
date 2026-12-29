import { Router } from "express";
import authRoutes from "./auth.routes";
import organizationRoutes from "./organization.routes";
import productRoutes from "./product.routes";
import categoryRoutes from "./category.routes";
import warehouseRoutes from "./warehouse.routes";
import supplierRoutes from "./supplier.routes";
import customerRoutes from "./customer.routes";
import inventoryRoutes from "./inventory.routes";
import purchaseRoutes from "./purchase.routes";
import saleRoutes from "./sale.routes";
import transferRoutes from "./transfer.routes";
import dashboardRoutes from "./dashboard.routes";
import reportRoutes from "./report.routes";
import auditLogRoutes from "./audit-log.routes";

const router = Router();

router.use("/auth", authRoutes);
router.use("/organizations", organizationRoutes);
router.use("/organizations/:organizationId/products", productRoutes);
router.use("/organizations/:organizationId/categories", categoryRoutes);
router.use("/organizations/:organizationId/warehouses", warehouseRoutes);
router.use("/organizations/:organizationId/suppliers", supplierRoutes);
router.use("/organizations/:organizationId/customers", customerRoutes);
router.use("/organizations/:organizationId/inventory", inventoryRoutes);
router.use("/organizations/:organizationId/purchases", purchaseRoutes);
router.use("/organizations/:organizationId/sales", saleRoutes);
router.use("/organizations/:organizationId/transfers", transferRoutes);
router.use("/organizations/:organizationId/dashboard", dashboardRoutes);
router.use("/organizations/:organizationId/reports", reportRoutes);
router.use("/organizations/:organizationId/audit-logs", auditLogRoutes);

export default router;