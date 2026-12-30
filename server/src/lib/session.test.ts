import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";
import {
  getSessionCookieValue,
  getSessionTokenFromCookieValue,
} from "./session";
import { hashPassword } from "./password";

function sign(token: string, secret: string) {
  const signature = createHmac("sha256", secret).update(token).digest("base64");
  return encodeURIComponent(`${token}.${signature}`);
}

describe("direct session validation helpers", () => {
  it("reads the Better Auth session cookie, including secure and URL-encoded values", () => {
    const signed = sign("session-token-1", "secret");
    assert.equal(
      getSessionCookieValue(`theme=dark; __Secure-better-auth.session_token=${signed}`),
      decodeURIComponent(signed),
    );
    assert.equal(
      getSessionCookieValue(`better-auth.session_token=${signed}; theme=dark`),
      decodeURIComponent(signed),
    );
    assert.equal(getSessionCookieValue("theme=dark"), null);
  });

  it("accepts a correctly signed cookie token when the shared secret is configured", () => {
    const signed = decodeURIComponent(sign("session-token-1", "secret"));
    assert.equal(getSessionTokenFromCookieValue(signed, "secret"), "session-token-1");
  });

  it("rejects a tampered signature when the shared secret is configured", () => {
    const signed = decodeURIComponent(sign("session-token-1", "secret"));
    assert.equal(getSessionTokenFromCookieValue(signed, "other-secret"), null);
    assert.equal(getSessionTokenFromCookieValue("session-token-1.bad", "secret"), null);
  });

  it("extracts the database token without a secret so server and client secrets do not have to be synchronized", () => {
    assert.equal(
      getSessionTokenFromCookieValue("session-token-1.signature", ""),
      "session-token-1",
    );
    assert.equal(getSessionTokenFromCookieValue("no-signature", ""), null);
  });
});

describe("invite credential hashing", () => {
  it("produces the salt:key format Better Auth verifies", async () => {
    const hash = await hashPassword("correct horse battery staple");
    const [salt = "", key = ""] = hash.split(":");
    assert.match(salt, /^[0-9a-f]{32}$/);
    assert.match(key, /^[0-9a-f]{128}$/);
  });
});
