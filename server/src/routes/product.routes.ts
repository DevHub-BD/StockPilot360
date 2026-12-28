import { Router } from "express";
import {
  createCategory,
  createProduct,
  deleteCategory,
  deleteProduct,
  getProduct,
  listCategories,
  listProducts,
  updateCategory,
  updateProduct,
} from "../controllers/product.controller";
import { authenticate, requireTenantUser } from "../middleware/auth";
import { requirePermission } from "../middleware/permissions";

const router = Router();

// Categories (mounted under /api/products/categories)
router.get(
  "/categories",
  authenticate,
  requireTenantUser,
  requirePermission("product:read"),
  listCategories,
);
router.post(
  "/categories",
  authenticate,
  requireTenantUser,
  requirePermission("product:create"),
  createCategory,
);
router.patch(
  "/categories/:categoryId",
  authenticate,
  requireTenantUser,
  requirePermission("product:update"),
  updateCategory,
);
router.delete(
  "/categories/:categoryId",
  authenticate,
  requireTenantUser,
  requirePermission("product:delete"),
  deleteCategory,
);

// Products (mounted under /api/products)
router.get(
  "/",
  authenticate,
  requireTenantUser,
  requirePermission("product:read"),
  listProducts,
);
router.get(
  "/:productId",
  authenticate,
  requireTenantUser,
  requirePermission("product:read"),
  getProduct,
);
router.post(
  "/",
  authenticate,
  requireTenantUser,
  requirePermission("product:create"),
  createProduct,
);
router.patch(
  "/:productId",
  authenticate,
  requireTenantUser,
  requirePermission("product:update"),
  updateProduct,
);
router.delete(
  "/:productId",
  authenticate,
  requireTenantUser,
  requirePermission("product:delete"),
  deleteProduct,
);

export default router;
