{}
import { Router } from "express";
import authRoutes from "./auth.routes";
import organizationRoutes from "./organization.routes";
import productRoutes from "./product.routes";
import categoryRoutes from "./category.routes";
import warehouseRoutes from "./warehouse.routes";
import supplierRoutes from "./supplier.routes";
import customerRoutes from "./customer.routes";

const router = Router();

router.use("/auth", authRoutes);
router.use("/organizations", organizationRoutes);
router.use("/organizations/:organizationId/products", productRoutes);
router.use("/organizations/:organizationId/categories", categoryRoutes);
router.use("/organizations/:organizationId/warehouses", warehouseRoutes);
router.use("/organizations/:organizationId/suppliers", supplierRoutes);
router.use("/organizations/:organizationId/customers", customerRoutes);

export default router;