export const SYSTEM_ROLES = [
  "SUPER_ADMIN",
  "OWNER",
  "ORG_ADMIN",
  "INVENTORY_MANAGER",
  "WAREHOUSE_MANAGER",
  "PROCUREMENT_OFFICER",
  "SALES_MANAGER",
  "FINANCE_OFFICER",
  "VIEWER",
] as const;

export type SystemRole = (typeof SYSTEM_ROLES)[number];

export const ROLE_LABELS: Record<SystemRole, string> = {
  SUPER_ADMIN: "Super Admin",
  OWNER: "Owner",
  ORG_ADMIN: "Org Admin",
  INVENTORY_MANAGER: "Inventory Manager",
  WAREHOUSE_MANAGER: "Warehouse Manager",
  PROCUREMENT_OFFICER: "Procurement Officer",
  SALES_MANAGER: "Sales Manager",
  FINANCE_OFFICER: "Finance Officer",
  VIEWER: "Viewer / Auditor",
};

export const ALL_PERMISSIONS = [
  "organisation:read",
  "organisation:update",
  "organisation:suspend",
  "settings:read",
  "settings:update",
  "subscription:view",
  "subscription:manage",
  "user:read",
  "user:create",
  "user:update",
  "user:disable",
  "role:manage",
  "product:read",
  "product:create",
  "product:update",
  "product:delete",
  "product:import",
  "product:export",
  "stock:read",
  "stock:adjust",
  "stock:count",
  "stock:approve_adjustment",
  "warehouse:read",
  "warehouse:manage",
  "transfer:read",
  "transfer:create",
  "transfer:approve",
  "transfer:dispatch",
  "transfer:receive",
  "supplier:read",
  "supplier:manage",
  "purchase_order:read",
  "purchase_order:create",
  "purchase_order:approve",
  "grn:create",
  "supplier_payment:create",
  "sales_order:read",
  "sales_order:create",
  "sales_order:update",
  "reservation:manage",
  "dispatch:create",
  "return:read",
  "return:create",
  "return:inspect",
  "intelligence:read",
  "finance:read",
  "finance:export",
  "report:read",
  "report:export",
  "audit:read",
  "platform:organisation_read",
  "platform:suspend",
  "platform:plan_manage",
  "platform:analytics_read",
] as const;

export type Permission = (typeof ALL_PERMISSIONS)[number];

const TENANT_PERMISSIONS = ALL_PERMISSIONS.filter(
  (permission) =>
    !permission.startsWith("platform:") &&
    permission !== "organisation:suspend",
);

export const ROLE_PERMISSIONS: Record<SystemRole, readonly Permission[]> = {
  SUPER_ADMIN: [
    "platform:organisation_read",
    "platform:suspend",
    "platform:plan_manage",
    "platform:analytics_read",
  ],
  OWNER: TENANT_PERMISSIONS,
  ORG_ADMIN: [
    "organisation:read",
    "settings:read",
    "subscription:view",
    "user:read",
    "user:create",
    "user:update",
    "user:disable",
    "role:manage",
    "product:read",
    "stock:read",
    "warehouse:read",
    "transfer:read",
    "supplier:read",
    "purchase_order:read",
    "sales_order:read",
    "intelligence:read",
    "report:read",
    "report:export",
    "audit:read",
  ],
  INVENTORY_MANAGER: [
    "product:read",
    "product:create",
    "product:update",
    "product:delete",
    "product:import",
    "product:export",
    "stock:read",
    "stock:adjust",
    "stock:count",
    "warehouse:read",
    "transfer:read",
    "transfer:create",
    "supplier:read",
    "purchase_order:read",
    "sales_order:read",
    "return:read",
    "return:inspect",
    "intelligence:read",
    "report:read",
    "report:export",
  ],
  WAREHOUSE_MANAGER: [
    "product:read",
    "stock:read",
    "stock:count",
    "warehouse:read",
    "warehouse:manage",
    "transfer:read",
    "transfer:create",
    "transfer:approve",
    "transfer:dispatch",
    "transfer:receive",
    "grn:create",
    "sales_order:read",
    "dispatch:create",
    "return:read",
    "return:create",
    "return:inspect",
    "intelligence:read",
    "report:read",
    "report:export",
  ],
  PROCUREMENT_OFFICER: [
    "product:read",
    "stock:read",
    "warehouse:read",
    "transfer:read",
    "supplier:read",
    "supplier:manage",
    "purchase_order:read",
    "purchase_order:create",
    "grn:create",
    "intelligence:read",
    "report:read",
    "report:export",
  ],
  SALES_MANAGER: [
    "product:read",
    "stock:read",
    "warehouse:read",
    "transfer:read",
    "purchase_order:read",
    "sales_order:read",
    "sales_order:create",
    "sales_order:update",
    "reservation:manage",
    "return:read",
    "return:create",
    "intelligence:read",
    "report:read",
    "report:export",
  ],
  FINANCE_OFFICER: [
    "product:read",
    "stock:read",
    "warehouse:read",
    "transfer:read",
    "supplier:read",
    "supplier_payment:create",
    "sales_order:read",
    "finance:read",
    "finance:export",
    "report:read",
    "report:export",
    "audit:read",
    "intelligence:read",
  ],
  VIEWER: [
    "product:read",
    "stock:read",
    "warehouse:read",
    "transfer:read",
    "purchase_order:read",
    "supplier:read",
    "sales_order:read",
    "intelligence:read",
    "report:read",
    "report:export",
    "audit:read",
  ],
};

export interface AccessProfile {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  organizationId: string | null;
  organizationName: string | null;
  permissions: string[];
}

export function isSystemRole(value: string): value is SystemRole {
  return (SYSTEM_ROLES as readonly string[]).includes(value);
}

export function isPermission(value: string): value is Permission {
  return (ALL_PERMISSIONS as readonly string[]).includes(value);
}

export function getRolePermissions(role: string): readonly Permission[] {
  return isSystemRole(role) ? ROLE_PERMISSIONS[role] : [];
}

export function hasPermission(
  permissions: readonly string[],
  required: string | readonly string[],
) {
  const requiredPermissions =
    typeof required === "string" ? [required] : required;
  return requiredPermissions.some((permission) =>
    permissions.includes(permission),
  );
}

export function canGrantPermissions(
  actorPermissions: readonly string[],
  requestedPermissions: readonly string[],
) {
  return requestedPermissions.every(
    (permission) =>
      actorPermissions.includes(permission) &&
      isPermission(permission) &&
      !permission.startsWith("platform:") &&
      permission !== "organisation:suspend",
  );
}
