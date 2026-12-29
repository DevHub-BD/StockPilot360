import assert from "node:assert/strict";
import test from "node:test";
import {
  financialTotals,
  csvRecord,
} from "../../../src/services/reporting.service";
import {
  auditLogQuerySchema,
  financialReportQuerySchema,
  salesReportQuerySchema,
} from "../../../src/validators/reporting.validator";
import {
  evaluatePermission,
  type RoleAssignment,
} from "../../../src/rbac/authorization";

test("financial totals keep purchase cost separate and omit unsupported COGS and profit", () => {
  assert.deepEqual(financialTotals("1200.5", "825.25"), {
    salesRevenue: "1200.50",
    receivedPurchaseCost: "825.25",
    costOfGoodsSold: null,
    grossProfit: null,
    costOfGoodsSoldAvailable: false,
  });
});

test("report query validators bound pagination and reject reversed dates", () => {
  assert.deepEqual(salesReportQuerySchema.parse({}), { period: "day" });
  assert.equal(
    salesReportQuerySchema.safeParse({
      from: "2026-12-03T00:00:00.000Z",
      to: "2026-12-02T00:00:00.000Z",
    }).success,
    false,
  );
  assert.equal(
    financialReportQuerySchema.safeParse({
      from: "not-a-date",
    }).success,
    false,
  );
  assert.deepEqual(auditLogQuerySchema.parse({}), {
    page: 1,
    pageSize: 20,
  });
  assert.equal(auditLogQuerySchema.safeParse({ pageSize: 101 }).success, false);
});

test("CSV records escape delimiters, quotes, newlines, and formula-leading cells", () => {
  assert.equal(
    csvRecord(["plain", "value,with,commas", 'a "quote"', "line\nbreak", "=1+1", null]),
    'plain,"value,with,commas","a ""quote""","line\nbreak",\'=1+1,\r\n',
  );
});

test("report permissions require tenant membership and the dedicated data permission", () => {
  const assignment: RoleAssignment = {
    userId: "user-1",
    roleCode: "OW",
    roleType: "SYSTEM",
    roleActive: true,
    roleScope: "TENANT",
    assignmentScope: "TENANT",
    organizationId: "org-1",
    membershipOrganizationId: "org-1",
    membershipStatus: "ACTIVE",
    membershipRole: "OW",
    organizationOwnerId: "user-1",
    permissionKeys: ["report:read", "finance:read", "valuation:read", "audit:read"],
  };
  assert.equal(
    evaluatePermission(assignment, "report:read", ["org-1"]).allowed,
    true,
  );
  assert.equal(
    evaluatePermission(assignment, "audit:read", ["org-2"]).allowed,
    false,
  );
  assert.equal(
    evaluatePermission(
      { ...assignment, permissionKeys: ["report:read"] },
      "finance:read",
      ["org-1"],
    ).allowed,
    false,
  );
});
