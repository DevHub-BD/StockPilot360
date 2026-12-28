import { z } from "zod";
import { Router } from "express";
import { organizationController } from "../controllers/organization.controller";
import { authenticate } from "../middleware/authenticate";
import { requirePermission } from "../middleware/authorize";
import { validateBody } from "../middleware/validate";

const updateOrganizationSchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    email: z.string().trim().email().max(254).optional(),
    phone: z.string().trim().min(1).max(40).optional(),
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, {
    message: "At least one organization field must be provided.",
  });

const createOrganizationSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(2)
      .max(100)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    type: z.enum([
      "RETAIL",
      "WHOLESALE",
      "DISTRIBUTION",
      "MANUFACTURING",
      "OTHER",
    ]),
    email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
    phone: z.string().trim().min(1).max(40),
  })
  .strict();

const addMemberSchema = z
  .object({
    email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
    role: z.enum(["OW", "OA", "IM", "WM", "PO", "SM", "FO", "VW"]),
  })
  .strict();

const assignRoleSchema = z
  .object({ roleId: z.string().trim().min(1).max(100) })
  .strict();

const createRoleSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    permissionKeys: z.array(z.string().trim().min(1).max(100)).max(100),
  })
  .strict();

const updateRolePermissionsSchema = z
  .object({
    permissionKeys: z.array(z.string().trim().min(1).max(100)).max(100),
  })
  .strict();

const router = Router();

router.use(authenticate);
router.post(
  "/",
  validateBody(createOrganizationSchema),
  organizationController.create,
);
router.get("/", organizationController.listMine);
router.get("/:organizationId", organizationController.getMine);
router.patch(
  "/:organizationId",
  requirePermission("organisation:update"),
  validateBody(updateOrganizationSchema),
  organizationController.update,
);
router.get(
  "/:organizationId/users",
  requirePermission("user:read"),
  organizationController.listMembers,
);
router.get(
  "/:organizationId/roles",
  requirePermission("role:manage"),
  organizationController.listRoles,
);
router.get(
  "/:organizationId/permissions",
  requirePermission("role:manage"),
  organizationController.listPermissions,
);
router.post(
  "/:organizationId/members",
  requirePermission("user:create"),
  validateBody(addMemberSchema),
  organizationController.addMember,
);
router.delete(
  "/:organizationId/members/:userId",
  requirePermission("user:disable"),
  organizationController.removeMember,
);
router.patch(
  "/:organizationId/members/:userId/role",
  requirePermission("role:manage"),
  validateBody(assignRoleSchema),
  organizationController.assignMemberRole,
);
router.post(
  "/:organizationId/roles",
  requirePermission("role:manage"),
  validateBody(createRoleSchema),
  organizationController.createRole,
);
router.put(
  "/:organizationId/roles/:roleId/permissions",
  requirePermission("role:manage"),
  validateBody(updateRolePermissionsSchema),
  organizationController.updateRolePermissions,
);

export default router;