import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AUTH_RATE_LIMITS,
  loginDestination,
  shouldRedirectOnboardingToDashboard,
  signInBlockCode,
} from "./auth-flow";
import { organizationSlugFromName } from "./organization-slug";
import { buildPasswordResetEmail } from "./password-reset-email";
import { resolveReportDateRange } from "./report-range";
import { createFixedWindowRateLimiter } from "./rate-limit";
import { formatLoadedCount, shouldShowEmptyState } from "./load-state";
import { shouldShowNoUsers } from "./user-list-state";

describe("StockPilot flow regressions", () => {
  it("keeps a generated company slug in sync until manually changed", () => {
    assert.equal(organizationSlugFromName("StockPilot Company"), "stockpilot-company");
    assert.equal(organizationSlugFromName("  A & B Traders  "), "a-b-traders");
  });

  it("routes SUPER_ADMIN to admin and unassigned users to onboarding", () => {
    assert.equal(loginDestination("SUPER_ADMIN", null), "/admin");
    assert.equal(loginDestination("OWNER", null), "/onboarding");
    assert.equal(loginDestination("OWNER", "org-1"), "/dashboard");
  });

  it("blocks disabled accounts and suspended organizations before password auth", () => {
    assert.equal(signInBlockCode("DISABLED", "ACTIVE"), "ACCOUNT_DISABLED");
    assert.equal(signInBlockCode("ACTIVE", "SUSPENDED"), "ORGANIZATION_SUSPENDED");
    assert.equal(signInBlockCode("ACTIVE", "ACTIVE"), null);
  });

  it("detects existing organization membership for onboarding redirects", () => {
    assert.equal(shouldRedirectOnboardingToDashboard("org-1"), true);
    assert.equal(shouldRedirectOnboardingToDashboard(null), false);
  });

  it("keeps the users empty state hidden while loading or before data loads", () => {
    assert.equal(shouldShowNoUsers(true, 0, false), false);
    assert.equal(shouldShowNoUsers(false, 0, false), false);
    assert.equal(shouldShowNoUsers(false, 0, true), true);
    assert.equal(shouldShowNoUsers(true, 0), false);
    assert.equal(shouldShowNoUsers(false, 0), true);
  });

  it("never shows empty states or counts before a successful load", () => {
    assert.equal(shouldShowEmptyState(false, false, 0), false);
    assert.equal(shouldShowEmptyState(true, false, 0), false);
    assert.equal(shouldShowEmptyState(false, true, 0), true);
    assert.equal(shouldShowEmptyState(false, true, 3), false);
    assert.equal(formatLoadedCount(false, false, 0), "");
    assert.equal(formatLoadedCount(true, true, 0), "");
    assert.equal(formatLoadedCount(false, true, 0), " (0)");
    assert.equal(formatLoadedCount(false, true, 3), " (3)");
  });

  it("validates report date ranges and defaults to the last 30 days", () => {
    const now = new Date("2026-12-29T12:00:00.000Z");
    assert.deepEqual(resolveReportDateRange(null, null, now), {
      from: "2026-11-30",
      to: "2026-12-29",
    });
    assert.equal(resolveReportDateRange("2026-02-30", "2026-03-01", now), null);
    assert.equal(resolveReportDateRange("2026-12-01", "2026-11-30", now), null);
    assert.equal(resolveReportDateRange("2024-01-01", "2026-12-29", now), null);
  });

  it("builds a usable reset email while escaping the reset link in HTML", () => {
    const email = buildPasswordResetEmail(
      "qa@example.test",
      "https://example.test/reset?x=1&y=<unsafe>",
      "StockPilot <noreply@example.test>",
    );
    assert.equal(email.to, "qa@example.test");
    assert.match(email.text, /https:\/\/example\.test\/reset/);
    assert.match(email.html, /&amp;y=&lt;unsafe&gt;/);
    assert.doesNotMatch(email.html, /y=<unsafe>/);
  });

  it("limits auth requests by client and releases them after the window", () => {
    let now = 0;
    const limiter = createFixedWindowRateLimiter(1, 60_000, () => now);
    assert.equal(limiter("ip-a").allowed, true);
    assert.equal(limiter("ip-a").allowed, false);
    assert.equal(limiter("ip-b").allowed, true);
    now = 60_000;
    assert.equal(limiter("ip-a").allowed, true);
  });

  it("configures strict Better Auth limits for sign-in and password reset", () => {
    assert.equal(AUTH_RATE_LIMITS.enabled, true);
    assert.deepEqual(AUTH_RATE_LIMITS.customRules["/sign-in/email"], {
      window: 60,
      max: 5,
    });
    assert.equal(AUTH_RATE_LIMITS.customRules["/request-password-reset"].max, 5);
  });
});
