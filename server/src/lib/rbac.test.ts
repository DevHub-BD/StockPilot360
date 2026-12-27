import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ALL_PERMISSIONS,
  SYSTEM_ROLES,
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
    assert.ok(!getRolePermissions("OWNER").some((permission) =>
      permission.startsWith("platform:"),
    ));
    assert.ok(!getRolePermissions("ORG_ADMIN").includes("organisation:suspend"));
  });

  it("gives Viewer read-only permissions", () => {
    const permissions = getRolePermissions("VIEWER");
    assert.ok(permissions.includes("product:read"));
    assert.ok(permissions.includes("audit:read"));
    assert.ok(!permissions.some((permission) =>
      permission.endsWith(":create") ||
      permission.endsWith(":update") ||
      permission.endsWith(":delete"),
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

  it("matches the required tenant page access matrix", () => {
    const tenantRoles = SYSTEM_ROLES.filter((role) => role !== "SUPER_ADMIN");
    for (const role of tenantRoles) {
      assert.ok(getRolePermissions(role).includes("product:read"), `${role} products`);
      assert.ok(getRolePermissions(role).includes("warehouse:read"), `${role} warehouses`);
      assert.ok(getRolePermissions(role).includes("transfer:read"), `${role} transfers`);
      assert.ok(getRolePermissions(role).includes("intelligence:read"), `${role} intelligence`);
      assert.ok(getRolePermissions(role).includes("report:read"), `${role} reports`);
    }

    for (const role of ["OWNER", "FINANCE_OFFICER"]) {
      assert.ok(getRolePermissions(role).includes("finance:read"));
    }
    for (const role of ["ORG_ADMIN", "FINANCE_OFFICER", "VIEWER"]) {
      assert.ok(getRolePermissions(role).includes("audit:read"));
    }
    for (const role of ["OWNER", "ORG_ADMIN"]) {
      assert.ok(getRolePermissions(role).includes("settings:read"));
      assert.ok(getRolePermissions(role).includes("user:read"));
    }
    for (const role of ["SALES_MANAGER", "INVENTORY_MANAGER", "WAREHOUSE_MANAGER", "PROCUREMENT_OFFICER", "VIEWER"]) {
      assert.ok(!getRolePermissions(role).includes("finance:read"), `${role} finance`);
      assert.ok(!getRolePermissions(role).includes("settings:read"), `${role} settings`);
      assert.ok(!getRolePermissions(role).includes("user:read"), `${role} users`);
    }
    assert.ok(!getRolePermissions("SUPER_ADMIN").includes("product:read"));
    assert.ok(getRolePermissions("SUPER_ADMIN").includes("platform:organisation_read"));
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
