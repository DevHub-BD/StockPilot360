import assert from "node:assert/strict";
import test from "node:test";
import { wouldCreateCategoryCycle } from "../../../src/services/category.service";
import { normalizeDecimal } from "../../../src/services/product.service";
import {
  evaluatePermission,
  type RoleAssignment,
} from "../../../src/rbac/authorization";

test("category cycle detection rejects self and ancestor parents", () => {
  assert.equal(
    wouldCreateCategoryCycle("cat-a", "cat-a", () => null),
    true,
  );
  assert.equal(
    wouldCreateCategoryCycle(
      "cat-a",
      "cat-c",
      (id) => ({ "cat-c": "cat-b", "cat-b": "cat-a" } as Record<string, string>)[id] ?? null,
    ),
    true,
  );
  assert.equal(
    wouldCreateCategoryCycle(
      "cat-a",
      "cat-c",
      (id) => ({ "cat-c": "cat-b", "cat-b": null } as Record<string, string | null>)[id],
    ),
    false,
  );
});

test("product decimal values reject negative and malformed values", () => {
  assert.equal(normalizeDecimal("12.500", 0), "12.500");
  assert.throws(() => normalizeDecimal(-1, 0), /non-negative/);
  assert.throws(() => normalizeDecimal("not-a-number", 0), /Invalid decimal/);
});

test("business routes remain tenant and permission scoped", () => {
  const assignment: RoleAssignment = {
    userId: "user-1",
    roleCode: "IM",
    roleType: "SYSTEM",
    roleActive: true,
    roleScope: "TENANT",
    assignmentScope: "TENANT",
    organizationId: "org-1",
    membershipOrganizationId: "org-1",
    membershipStatus: "ACTIVE",
    membershipRole: "IM",
    organizationOwnerId: "owner-1",
    permissionKeys: ["product:read", "product:create"],
  };

  assert.equal(
    evaluatePermission(assignment, "product:read", ["org-1"]).allowed,
    true,
  );
  assert.equal(
    evaluatePermission(assignment, "product:read", ["org-2"]).allowed,
    false,
  );
  assert.equal(
    evaluatePermission(assignment, "warehouse:manage", ["org-1"]).allowed,
    false,
  );
});
