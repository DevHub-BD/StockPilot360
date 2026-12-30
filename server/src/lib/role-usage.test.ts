import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isCustomRoleInUse } from "./role-usage";

describe("custom role usage guard", () => {
  it("blocks updates while users are assigned and allows unused roles", () => {
    assert.equal(isCustomRoleInUse(1), true);
    assert.equal(isCustomRoleInUse(42), true);
    assert.equal(isCustomRoleInUse(0), false);
  });
});
