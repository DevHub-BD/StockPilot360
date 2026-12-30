import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createFixedWindowRateLimiter } from "../../../client/src/lib/rate-limit";

describe("fixed-window rate limiter", () => {
  it("allows up to the configured count and returns retry details thereafter", () => {
    let now = 1_000;
    const limit = createFixedWindowRateLimiter(2, 10_000, () => now);

    assert.deepEqual(limit("client-a"), {
      allowed: true,
      remaining: 1,
      retryAfterSeconds: 10,
    });
    assert.equal(limit("client-a").allowed, true);
    assert.deepEqual(limit("client-a"), {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: 10,
    });

    now += 10_000;
    assert.equal(limit("client-a").allowed, true);
  });

  it("keeps client buckets separate", () => {
    const limit = createFixedWindowRateLimiter(1, 1_000, () => 0);

    assert.equal(limit("client-a").allowed, true);
    assert.equal(limit("client-a").allowed, false);
    assert.equal(limit("client-b").allowed, true);
  });
});
