import { Router } from "express";
import { reportingController } from "../controllers/reporting.controller";
import { authenticate } from "../middleware/authenticate";
import { requirePermission } from "../middleware/authorize";
import { validateQuery } from "../middleware/validate";
import {
  financialReportQuerySchema,
  inventoryReportQuerySchema,
  purchasesReportQuerySchema,
  salesReportQuerySchema,
  transfersReportQuerySchema,
} from "../validators/reporting.validator";

const router = Router({ mergeParams: true });
router.use(authenticate);

router.get(
  "/sales",
  requirePermission("report:read"),
  requirePermission("finance:read"),
  validateQuery(salesReportQuerySchema),
  reportingController.sales,
);
router.get(
  "/purchases",
  requirePermission("report:read"),
  requirePermission("finance:read"),
  validateQuery(purchasesReportQuerySchema),
  reportingController.purchases,
);
router.get(
  "/inventory",
  requirePermission("report:read"),
  requirePermission("valuation:read"),
  validateQuery(inventoryReportQuerySchema),
  reportingController.inventory,
);
router.get(
  "/transfers",
  requirePermission("report:read"),
  validateQuery(transfersReportQuerySchema),
  reportingController.transfers,
);
router.get(
  "/financial",
  requirePermission("finance:read"),
  validateQuery(financialReportQuerySchema),
  reportingController.financial,
);

router.get(
  "/exports/products.csv",
  requirePermission("report:export"),
  requirePermission("finance:read"),
  reportingController.productsCsv,
);
router.get(
  "/exports/inventory.csv",
  requirePermission("report:export"),
  requirePermission("valuation:read"),
  reportingController.inventoryCsv,
);
router.get(
  "/exports/sales.csv",
  requirePermission("report:export"),
  requirePermission("finance:read"),
  reportingController.salesCsv,
);
router.get(
  "/exports/purchases.csv",
  requirePermission("report:export"),
  requirePermission("finance:read"),
  reportingController.purchasesCsv,
);
router.get(
  "/exports/transfers.csv",
  requirePermission("report:export"),
  reportingController.transfersCsv,
);

export default router;
