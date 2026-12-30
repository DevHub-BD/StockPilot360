import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ALL_PERMISSIONS,
  SYSTEM_ROLES,
  canAssignRole,
  canGrantPermissions,
  getRolePermissions,
  isSystemRole,
} from "./rbac";

describe("role permissions", () => {
  it("defines the nine documented system roles", () => {
    assert.deepEqual(SYSTEM_ROLES, [
      "SUPER_ADMIN",
      "OWNER",
      "ORG_ADMIN",
      "INVENTORY_MANAGER",
      "WAREHOUSE_MANAGER",
      "PROCUREMENT_OFFICER",
      "SALES_MANAGER",
      "FINANCE_OFFICER",
      "VIEWER",
    ]);
  });

  it("separates high-impact module permissions by job role", () => {
    assert.ok(getRolePermissions("OWNER").includes("stock:approve_adjustment"));
    assert.ok(getRolePermissions("WAREHOUSE_MANAGER").includes("transfer:receive"));
    assert.ok(!getRolePermissions("WAREHOUSE_MANAGER").includes("purchase_order:approve"));
    assert.ok(getRolePermissions("PROCUREMENT_OFFICER").includes("purchase_order:create"));
    assert.ok(!getRolePermissions("PROCUREMENT_OFFICER").includes("dispatch:create"));
    assert.ok(getRolePermissions("SALES_MANAGER").includes("sales_order:create"));
    assert.ok(!getRolePermissions("SALES_MANAGER").includes("stock:adjust"));
    assert.ok(getRolePermissions("FINANCE_OFFICER").includes("finance:read"));
    assert.ok(!getRolePermissions("FINANCE_OFFICER").includes("product:update"));
    assert.ok(!getRolePermissions("SUPER_ADMIN").includes("purchase_order:create"));
  });

  it("keeps platform permissions exclusive to Super Admin", () => {
    assert.ok(getRolePermissions("SUPER_ADMIN").includes("platform:suspend"));
    assert.ok(getRolePermissions("SUPER_ADMIN").includes("platform:plan_manage"));
    assert.ok(getRolePermissions("SUPER_ADMIN").includes("platform:audit_read"));
    assert.ok(!getRolePermissions("OWNER").some((permission) =>
      permission.startsWith("platform:"),
    ));
    assert.ok(!getRolePermissions("ORG_ADMIN").includes("organisation:suspend"));
  });

  it("gives Viewer read-only permissions", () => {
    const permissions = getRolePermissions("VIEWER");
    assert.ok(permissions.includes("product:read"));
    assert.ok(permissions.includes("audit:read"));
    assert.ok(!permissions.includes("report:export"));
    assert.ok(!permissions.includes("finance:read"));
    assert.ok(!permissions.some((permission) =>
      permission.endsWith(":create") ||
      permission.endsWith(":update") ||
      permission.endsWith(":delete") ||
      permission.endsWith(":manage") ||
      permission.endsWith(":approve") ||
      permission.endsWith(":adjust") ||
      permission.endsWith(":suspend"),
    ));
  });

  it("blocks privilege escalation and custom platform grants", () => {
    const actorPermissions = getRolePermissions("ORG_ADMIN");
    assert.equal(
      canGrantPermissions(actorPermissions, getRolePermissions("OWNER")),
      false,
    );
    assert.equal(
      canGrantPermissions(actorPermissions, ["platform:analytics_read"]),
      false,
    );
    assert.equal(isSystemRole("SUPER_ADMIN"), true);
    assert.equal(isSystemRole("CUSTOM_ROLE"), false);
  });

  it("uses the same complete permission catalog for both application tiers", () => {
    assert.ok(ALL_PERMISSIONS.includes("stock:approve_adjustment"));
    assert.ok(ALL_PERMISSIONS.includes("purchase_order:create"));
    assert.ok(ALL_PERMISSIONS.includes("organisation:suspend"));
    assert.equal(new Set(ALL_PERMISSIONS).size, ALL_PERMISSIONS.length);
  });

  it("matches the role-wise data scope from the spec", () => {
    // Org Admin is users/settings/roles/subscription only — no business data.
    for (const permission of [
      "product:read",
      "stock:read",
      "warehouse:read",
      "sales_order:read",
      "purchase_order:read",
      "finance:read",
      "intelligence:read",
    ]) {
      assert.ok(
        !getRolePermissions("ORG_ADMIN").includes(permission as never),
        `ORG_ADMIN should not have ${permission}`,
      );
    }
    assert.ok(getRolePermissions("ORG_ADMIN").includes("user:create"));
    assert.ok(getRolePermissions("ORG_ADMIN").includes("role:manage"));
    assert.ok(getRolePermissions("ORG_ADMIN").includes("settings:read"));

    // Inventory Manager: products/stock/count, cannot inspect returns or sell.
    assert.ok(getRolePermissions("INVENTORY_MANAGER").includes("product:create"));
    assert.ok(getRolePermissions("INVENTORY_MANAGER").includes("stock:adjust"));
    assert.ok(!getRolePermissions("INVENTORY_MANAGER").includes("return:inspect"));
    assert.ok(!getRolePermissions("INVENTORY_MANAGER").includes("purchase_order:create"));
    assert.ok(!getRolePermissions("INVENTORY_MANAGER").includes("sales_order:create"));
    assert.ok(!getRolePermissions("INVENTORY_MANAGER").includes("finance:read"));

    // Warehouse Manager: warehouse/transfer/GRN/dispatch/returns only.
    assert.ok(getRolePermissions("WAREHOUSE_MANAGER").includes("transfer:receive"));
    assert.ok(getRolePermissions("WAREHOUSE_MANAGER").includes("grn:create"));
    assert.ok(getRolePermissions("WAREHOUSE_MANAGER").includes("dispatch:create"));
    assert.ok(getRolePermissions("WAREHOUSE_MANAGER").includes("return:inspect"));
    assert.ok(!getRolePermissions("WAREHOUSE_MANAGER").includes("purchase_order:create"));
    assert.ok(!getRolePermissions("WAREHOUSE_MANAGER").includes("sales_order:create"));
    assert.ok(!getRolePermissions("WAREHOUSE_MANAGER").includes("stock:adjust"));

    // Procurement Officer: suppliers/PO/GRN only; cannot approve or pay.
    assert.ok(getRolePermissions("PROCUREMENT_OFFICER").includes("purchase_order:create"));
    assert.ok(!getRolePermissions("PROCUREMENT_OFFICER").includes("purchase_order:approve"));
    assert.ok(!getRolePermissions("PROCUREMENT_OFFICER").includes("supplier_payment:create"));
    assert.ok(!getRolePermissions("PROCUREMENT_OFFICER").includes("sales_order:create"));
    assert.ok(!getRolePermissions("PROCUREMENT_OFFICER").includes("finance:read"));

    // Sales Manager: sales/reserve/returns; no dispatch, no profit, no product edit.
    assert.ok(getRolePermissions("SALES_MANAGER").includes("sales_order:create"));
    assert.ok(getRolePermissions("SALES_MANAGER").includes("reservation:manage"));
    assert.ok(!getRolePermissions("SALES_MANAGER").includes("dispatch:create"));
    assert.ok(!getRolePermissions("SALES_MANAGER").includes("product:create"));
    assert.ok(!getRolePermissions("SALES_MANAGER").includes("finance:read"));
    assert.ok(!getRolePermissions("SALES_MANAGER").includes("stock:adjust"));

    // Finance Officer: finance/profit/payments; no product edit/dispatch/PO create.
    assert.ok(getRolePermissions("FINANCE_OFFICER").includes("finance:read"));
    assert.ok(getRolePermissions("FINANCE_OFFICER").includes("supplier_payment:create"));
    assert.ok(!getRolePermissions("FINANCE_OFFICER").includes("product:update"));
    assert.ok(!getRolePermissions("FINANCE_OFFICER").includes("dispatch:create"));
    assert.ok(!getRolePermissions("FINANCE_OFFICER").includes("purchase_order:create"));
  });

  it("enforces the role assignment rules from section 8", () => {
    const adminPerms = getRolePermissions("ORG_ADMIN");
    const ownerPerms = getRolePermissions("OWNER");

    // Org Admin can invite operational roles but never Owner/Org Admin/SA.
    assert.equal(
      canAssignRole("ORG_ADMIN", adminPerms, "INVENTORY_MANAGER", getRolePermissions("INVENTORY_MANAGER")),
      true,
    );
    assert.equal(
      canAssignRole("ORG_ADMIN", adminPerms, "FINANCE_OFFICER", getRolePermissions("FINANCE_OFFICER")),
      true,
    );
    assert.equal(
      canAssignRole("ORG_ADMIN", adminPerms, "OWNER", getRolePermissions("OWNER")),
      false,
    );
    assert.equal(
      canAssignRole("ORG_ADMIN", adminPerms, "ORG_ADMIN", getRolePermissions("ORG_ADMIN")),
      false,
    );
    assert.equal(
      canAssignRole("ORG_ADMIN", adminPerms, "SUPER_ADMIN", getRolePermissions("SUPER_ADMIN")),
      false,
    );

    // Owner can assign tenant system roles but never Super Admin.
    assert.equal(
      canAssignRole("OWNER", ownerPerms, "ORG_ADMIN", getRolePermissions("ORG_ADMIN")),
      true,
    );
    assert.equal(
      canAssignRole("OWNER", ownerPerms, "SUPER_ADMIN", getRolePermissions("SUPER_ADMIN")),
      false,
    );

    // Custom roles stay within the creator's permission set.
    assert.equal(
      canAssignRole("ORG_ADMIN", adminPerms, "custom-role-id", ["product:delete"]),
      false,
    );
    assert.equal(
      canAssignRole("ORG_ADMIN", adminPerms, "custom-role-id", ["audit:read"]),
      true,
    );
  });

  it("limits high-impact actions to the specified tenant roles", () => {
    const allows = (role: string, permission: string) =>
      getRolePermissions(role).some((key) => key === permission);

    assert.ok(allows("OWNER", "product:delete"));
    assert.ok(allows("INVENTORY_MANAGER", "product:delete"));
    assert.ok(!allows("VIEWER", "product:delete"));
    assert.ok(!allows("INVENTORY_MANAGER", "purchase_order:create"));
    assert.ok(allows("PROCUREMENT_OFFICER", "purchase_order:create"));
    assert.ok(!allows("SALES_MANAGER", "stock:adjust"));
    assert.ok(!allows("PROCUREMENT_OFFICER", "dispatch:create"));
    assert.ok(!allows("FINANCE_OFFICER", "product:update"));
    assert.ok(!allows("SUPER_ADMIN", "purchase_order:create"));
    assert.ok(allows("WAREHOUSE_MANAGER", "transfer:dispatch"));
  });
});
