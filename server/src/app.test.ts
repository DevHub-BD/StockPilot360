import assert from "node:assert/strict";
import type { Express } from "express";
import type { Server } from "node:http";
import { after, before, describe, it } from "node:test";

describe("API fallback and rate limiting", () => {
  let server: Server;
  let baseUrl = "";

  before(async () => {
    process.env.API_RATE_LIMIT_MAX = "2";
    process.env.API_RATE_LIMIT_WINDOW_MS = "60000";
    const { default: app } = await import("./app.js") as unknown as { default: Express };
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const address = server.address();
    assert.ok(address && typeof address === "object");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    delete process.env.API_RATE_LIMIT_MAX;
    delete process.env.API_RATE_LIMIT_WINDOW_MS;
    if (!server) return;
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  it("returns a standard JSON 404 for unknown routes", async () => {
    const response = await fetch(`${baseUrl}/api/unknown-route`);
    assert.equal(response.status, 404);
    assert.match(response.headers.get("content-type") ?? "", /application\/json/);
    const body = await response.json() as { code?: string; message?: string };
    assert.equal(body.code, "NOT_FOUND");
    assert.match(body.message ?? "", /No API route matches GET \/api\/unknown-route/);
  });

  it("returns a JSON 429 with retry headers when the API limit is exceeded", async () => {
    const allowedResponse = await fetch(`${baseUrl}/api/unknown-route`);
    assert.equal(allowedResponse.status, 404);
    assert.equal(allowedResponse.headers.get("x-ratelimit-limit"), "2");

    const blockedResponse = await fetch(`${baseUrl}/api/unknown-route`);
    assert.equal(blockedResponse.status, 429);
    assert.match(blockedResponse.headers.get("content-type") ?? "", /application\/json/);
    const retryAfter = Number(blockedResponse.headers.get("retry-after"));
    assert.ok(Number.isInteger(retryAfter) && retryAfter >= 1 && retryAfter <= 60);
    assert.equal(blockedResponse.headers.get("x-ratelimit-remaining"), "0");
    assert.deepEqual(await blockedResponse.json(), {
      code: "RATE_LIMITED",
      message: "Too many requests. Please try again later.",
    });
  });
});
