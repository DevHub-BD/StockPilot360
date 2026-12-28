{}
import { Router } from "express";
import {
  addOrganizationUser,
  createOrganizationRole,
  deactivateOrganizationRole,
  deleteOrganizationRole,
  listAuditLogs,
  getCurrentUser,
  listOrganizationUsers,
  listRoles,
  updateUserRole,
  updateOrganizationRole,
  updateUserStatus,
} from "../controllers/user.controller";
import { inviteOrganizationUser } from "../controllers/invite.controller";
import { authenticate, requireTenantUser } from "../middleware/auth";
import { requirePermission } from "../middleware/permissions";

const router = Router();

router.get("/me", authenticate, getCurrentUser);
router.get(
  "/audit",
  authenticate,
  requireTenantUser,
  requirePermission("audit:read"),
  listAuditLogs,
);
router.get(
  "/roles",
  authenticate,
  requireTenantUser,
  requirePermission("role:manage"),
  listRoles,
);
router.get(
  "/users",
  authenticate,
  requireTenantUser,
  requirePermission("user:read"),
  listOrganizationUsers,
);
router.post(
  "/users",
  authenticate,
  requireTenantUser,
  requirePermission("user:create"),
  addOrganizationUser,
);
router.post(
  "/users/invite",
  authenticate,
  requireTenantUser,
  requirePermission("user:create"),
  inviteOrganizationUser,
);
router.patch(
  "/users/:userId/role",
  authenticate,
  requireTenantUser,
  requirePermission("role:manage"),
  updateUserRole,
);
router.patch(
  "/users/:userId/status",
  authenticate,
  requireTenantUser,
  requirePermission("user:disable"),
  updateUserStatus,
);
router.post(
  "/roles",
  authenticate,
  requireTenantUser,
  requirePermission("role:manage"),
  createOrganizationRole,
);
router.patch(
  "/roles/:roleId/deactivate",
  authenticate,
  requireTenantUser,
  requirePermission("role:manage"),
  deactivateOrganizationRole,
);
router.patch(
  "/roles/:roleId",
  authenticate,
  requireTenantUser,
  requirePermission("role:manage"),
  updateOrganizationRole,
);
router.delete(
  "/roles/:roleId",
  authenticate,
  requireTenantUser,
  requirePermission("role:manage"),
  deleteOrganizationRole,
);

export default router;