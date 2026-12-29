import assert from "node:assert/strict";
import test from "node:test";
import { SignJWT } from "jose";
import express from "express";
import type { AddressInfo } from "node:net";
import {
  createAccessToken,
  getAccessTokenExpiration,
  verifyJWT,
} from "../../src/lib/jwt";
import { createAuthenticate } from "../../src/middleware/authenticate";

const testSecret = "test-only-secret-that-is-at-least-32-bytes";
process.env.JWT_SECRET = testSecret;

test("JWT verification rejects malformed and expired tokens", async () => {
  await assert.rejects(verifyJWT("not-a-jwt"));

  const expiredToken = await new SignJWT({ sid: "session-1" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject("user-1")
    .setIssuer("stockpilot360-api")
    .setAudience("stockpilot360-api")
    .setExpirationTime(1)
    .sign(new TextEncoder().encode(testSecret));

  await assert.rejects(verifyJWT(expiredToken));
});

test("protected middleware verifies JWTs and rejects revoked sessions", async () => {
  const token = await createAccessToken(
    "user-1",
    "session-1",
    getAccessTokenExpiration(),
  );
  let sessionActive = true;
  const authenticate = createAuthenticate(
    verifyJWT,
    async (userId) =>
      userId === "user-1"
        ? { id: userId, email: "user@example.com", name: "Test User" }
        : null,
    async (sessionId, userId) =>
      sessionActive && sessionId === "session-1" && userId === "user-1",
  );
  const app = express();
  app.get("/protected", authenticate, (_request, response) => {
    response.json({ success: true });
  });
  const server = app.listen(0, "127.0.0.1");

  try {
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const address = server.address() as AddressInfo;
    const url = `http://127.0.0.1:${address.port}/protected`;

    const missingToken = await fetch(url);
    assert.equal(missingToken.status, 401);

    const validToken = await fetch(url, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(validToken.status, 200);
    assert.deepEqual(await validToken.json(), { success: true });

    sessionActive = false;
    const revokedToken = await fetch(url, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(revokedToken.status, 401);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
