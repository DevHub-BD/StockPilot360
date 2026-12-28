import assert from "node:assert/strict";
import test from "node:test";
import {
  AuthorizationService,
  evaluatePermission,
  type RoleAssignment,
} from "./authorization";

const tenantAssignment: RoleAssignment = {
  userId: "user-1",
  roleCode: "OW",
  roleType: "SYSTEM",
  roleActive: true,
  roleScope: "TENANT",
  assignmentScope: "TENANT",
  organizationId: "org-1",
  membershipOrganizationId: "org-1",
  membershipRole: "OW",
  membershipStatus: "ACTIVE",
  organizationOwnerId: "user-1",
  permissionKeys: ["product:read"],
};

test("tenant permission checks enforce permission and organization scope", () => {
  assert.equal(
    evaluatePermission(tenantAssignment, "product:read", ["org-1"]).allowed,
    true,
  );
  assert.deepEqual(
    evaluatePermission(tenantAssignment, "product:read", ["org-2"]),
    {
      allowed: false,
      reason: "TENANT_CONTEXT_MISMATCH",
      organizationId: "org-1",
    },
  );
  assert.deepEqual(
    evaluatePermission(tenantAssignment, "product:write", ["org-1"]),
    {
      allowed: false,
      reason: "MISSING_PERMISSION",
      organizationId: "org-1",
    },
  );
  assert.deepEqual(
    evaluatePermission(tenantAssignment, "organisation:suspend", ["org-1"]),
    {
      allowed: false,
      reason: "PLATFORM_PERMISSION_ON_TENANT",
      organizationId: "org-1",
    },
  );
  assert.deepEqual(
    evaluatePermission(
      { ...tenantAssignment, membershipStatus: "INACTIVE" },
      "product:read",
      ["org-1"],
    ),
    {
      allowed: false,
      reason: "MEMBERSHIP_INACTIVE",
      organizationId: "org-1",
    },
  );
});

test("custom tenant roles authorize from UserRole permissions, not the legacy role label", async () => {
  const customAssignment: RoleAssignment = {
    ...tenantAssignment,
    roleCode: null,
    roleType: "CUSTOM",
    membershipRole: "OA",
    organizationOwnerId: "owner-1",
    permissionKeys: ["user:read"],
  };

  const service = new AuthorizationService({
    async findAssignment() {
      return customAssignment;
    },
    async writePermissionDenial() {},
  });

  assert.deepEqual(
    await service.authorize("user-1", "user:read", ["org-1"]),
    {
      allowed: true,
      context: {
        roleCode: null,
        roleType: "CUSTOM",
        scope: "TENANT",
        organizationId: "org-1",
      },
    },
  );
  assert.deepEqual(
    await service.authorize("user-1", "user:read", ["org-2"]),
    {
      allowed: false,
      reason: "TENANT_CONTEXT_MISMATCH",
      organizationId: "org-1",
    },
  );
});
