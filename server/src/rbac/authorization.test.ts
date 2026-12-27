import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import express, {
  type ErrorRequestHandler,
  type RequestHandler,
} from "express";
import {
  AuthorizationService,
  assertOwnerRetained,
  canGrantPermissions,
  evaluatePermission,
  type RoleAssignment,
  type RbacRepository,
} from "./authorization";
import { createAuthenticate } from "../middleware/authenticate";
import { requirePermission } from "../middleware/authorize";
import type { AuthenticatedRequest } from "../middleware/authenticate";
import { createJWTVerifier } from "../lib/jwt";

function tenantAssignment(
  overrides: Partial<RoleAssignment> = {},
): RoleAssignment {
  return {
    userId: "user-1",
    roleCode: "OW",
    roleType: "SYSTEM",
    roleActive: true,
    roleScope: "TENANT",
    assignmentScope: "TENANT",
    organizationId: "tenant-a",
    membershipOrganizationId: "tenant-a",
    membershipRole: "OW",
    organizationOwnerId: "user-1",
    permissionKeys: [],
    ...overrides,
  };
}

test("RBAC-01: Viewer without product:delete is denied", () => {
  const decision = evaluatePermission(
    tenantAssignment({ roleCode: "VW" }),
    "product:delete",
  );
  assert.equal(decision.allowed, false);
});

test("RBAC-02: Inventory Manager without purchase_order:create is denied", () => {
  const decision = evaluatePermission(
    tenantAssignment({ roleCode: "IM" }),
    "purchase_order:create",
  );
  assert.equal(decision.allowed, false);
});

test("RBAC-03: Sales Manager without stock:adjust is denied", () => {
  const decision = evaluatePermission(
    tenantAssignment({ roleCode: "SM" }),
    "stock:adjust",
  );
  assert.equal(decision.allowed, false);
});

test("RBAC-04: Procurement Officer without dispatch:create is denied", () => {
  const decision = evaluatePermission(
    tenantAssignment({ roleCode: "PO" }),
    "dispatch:create",
  );
  assert.equal(decision.allowed, false);
});

test("RBAC-05: Finance Officer without product:update is denied", () => {
  const decision = evaluatePermission(
    tenantAssignment({ roleCode: "FO" }),
    "product:update",
  );
  assert.equal(decision.allowed, false);
});

test(
  "RBAC-06: Self-approval policy is not enabled",
  { skip: "D-16 requires approval of SoD enablement and thresholds." },
  () => {},
);

test("RBAC-07: A role manager cannot grant permissions they do not hold", () => {
  assert.equal(
    canGrantPermissions(
      ["product:read", "stock:read"],
      ["product:read", "role:manage"],
    ),
    false,
  );
  assert.equal(
    canGrantPermissions(["product:read", "stock:read"], ["stock:read"]),
    true,
  );
});

test("RBAC-08: A tenant role cannot use a platform permission", () => {
  const decision = evaluatePermission(
    tenantAssignment({
      permissionKeys: ["platform:analytics_read"],
    }),
    "platform:analytics_read",
  );
  assert.deepEqual(decision, {
    allowed: false,
    reason: "PLATFORM_PERMISSION_ON_TENANT",
    organizationId: "tenant-a",
  });
});

test("RBAC-09: A platform role cannot use tenant business permissions", () => {
  const decision = evaluatePermission(
    tenantAssignment({
      roleCode: "SA",
      roleScope: "PLATFORM",
      assignmentScope: "PLATFORM",
      organizationId: null,
      membershipOrganizationId: null,
      permissionKeys: ["product:read"],
    }),
    "product:read",
  );
  assert.equal(decision.allowed, false);
  assert.equal(
    decision.allowed ? null : decision.reason,
    "TENANT_PERMISSION_ON_PLATFORM",
  );

  const tenantScopedSa = evaluatePermission(
    tenantAssignment({ roleCode: "SA", permissionKeys: ["organisation:read"] }),
    "organisation:read",
  );
  assert.equal(tenantScopedSa.allowed, false);
  assert.equal(
    tenantScopedSa.allowed ? null : tenantScopedSa.reason,
    "ROLE_SCOPE_MISMATCH",
  );
});

test("RBAC-10: A client-supplied different organization is denied", () => {
  const decision = evaluatePermission(
    tenantAssignment({ permissionKeys: ["product:read"] }),
    "product:read",
    ["tenant-b"],
  );
  assert.equal(decision.allowed, false);
  assert.equal(
    decision.allowed ? null : decision.reason,
    "TENANT_CONTEXT_MISMATCH",
  );
});

test("RBAC-11: An inactive or revoked role assignment is denied", () => {
  const inactive = evaluatePermission(
    tenantAssignment({
      roleActive: false,
      permissionKeys: ["product:read"],
    }),
    "product:read",
  );
  const revoked = evaluatePermission(null, "product:read");
  assert.equal(inactive.allowed, false);
  assert.equal(revoked.allowed, false);
});

test("Express authorization denies role or owner mismatches like the dashboard", async () => {
  const mismatches: RoleAssignment[] = [
    tenantAssignment({
      roleCode: "IM",
      membershipRole: "OW",
      permissionKeys: ["product:read"],
    }),
    tenantAssignment({
      membershipRole: "OW",
      organizationOwnerId: "user-2",
      permissionKeys: ["product:read"],
    }),
    tenantAssignment({
      membershipRole: "IM",
      organizationOwnerId: "user-1",
      permissionKeys: ["product:read"],
    }),
    tenantAssignment({
      roleCode: null,
      roleType: "CUSTOM",
      membershipRole: "OW",
      permissionKeys: ["product:read"],
    }),
  ];

  for (const assignment of mismatches) {
    const service = new AuthorizationService({
      findAssignment: async () => assignment,
      writePermissionDenial: async () => {},
    });
    const decision = await service.authorize("user-1", "product:read");
    assert.deepEqual(decision, {
      allowed: false,
      reason: "ROLE_ASSIGNMENT_MISMATCH",
      organizationId: "tenant-a",
    });
  }
});

test("Express authorization rejects a platform role assigned alongside tenant membership", async () => {
  const platformAssignment = tenantAssignment({
    roleCode: "SA",
    roleType: "SYSTEM",
    roleScope: "PLATFORM",
    assignmentScope: "PLATFORM",
    organizationId: null,
    membershipOrganizationId: "tenant-a",
    membershipRole: "OW",
    organizationOwnerId: "user-1",
    permissionKeys: ["platform:analytics_read"],
  });
  const service = new AuthorizationService({
    findAssignment: async () => platformAssignment,
    writePermissionDenial: async () => {},
  });

  const decision = await service.authorize(
    "user-1",
    "platform:analytics_read",
  );

  assert.deepEqual(decision, {
    allowed: false,
    reason: "ROLE_ASSIGNMENT_MISMATCH",
    organizationId: null,
  });
});

test(
  "RBAC-11b: Disabled-user rejection",
  { skip: "D-13 is unresolved; Better Auth User has no approved disabled status." },
  () => {},
);

test("RBAC-12: A custom role receives only its selected permissions", () => {
  const customRole = tenantAssignment({
    roleCode: null,
    roleType: "CUSTOM",
    permissionKeys: ["product:read"],
  });
  assert.equal(
    evaluatePermission(customRole, "product:read").allowed,
    true,
  );
  assert.equal(
    evaluatePermission(customRole, "product:delete").allowed,
    false,
  );
});

test("RBAC-13: Removing or demoting the last Owner is blocked", () => {
  assert.throws(
    () => assertOwnerRetained("OW", null, 1),
    { name: "LastOwnerError" },
  );
  assert.throws(
    () => assertOwnerRetained("OW", "OA", 1),
    { name: "LastOwnerError" },
  );
  assert.doesNotThrow(() => assertOwnerRetained("OW", "OA", 2));
});

test("Permission denial is audited before returning 403", async () => {
  const audits: Array<{ organizationId: string | null; reason: string }> = [];
  const repository: RbacRepository = {
    findAssignment: async () =>
      tenantAssignment({ permissionKeys: ["product:read"] }),
    writePermissionDenial: async (audit) => {
      audits.push({
        organizationId: audit.organizationId,
        reason: audit.reason,
      });
    },
  };
  const authorization = new AuthorizationService(repository);
  const attachUser: RequestHandler = (request, _response, next) => {
    (request as AuthenticatedRequest).user = {
      id: "user-1",
      email: "user@example.test",
      name: "Test User",
    };
    next();
  };
  const app = express();
  app.get(
    "/protected/:organizationId",
    attachUser,
    requirePermission("product:read", authorization),
    (_request, response) => response.sendStatus(204),
  );

  await withHttpServer(app, async (url) => {
    const sameTenantResponse = await fetch(`${url}/protected/tenant-a`);
    assert.equal(sameTenantResponse.status, 204);

    const otherTenantResponse = await fetch(`${url}/protected/tenant-b`);
    assert.equal(otherTenantResponse.status, 403);
  });

  assert.deepEqual(audits, [
    { organizationId: "tenant-a", reason: "TENANT_CONTEXT_MISMATCH" },
  ]);
});

test("Permission denial audit failures are propagated without authorizing the request", async () => {
  let protectedHandlerReached = false;
  const repository: RbacRepository = {
    findAssignment: async () => null,
    writePermissionDenial: async () => {
      throw new Error("Audit storage unavailable");
    },
  };
  const authorization = new AuthorizationService(repository);
  const attachUser: RequestHandler = (request, _response, next) => {
    (request as AuthenticatedRequest).user = {
      id: "user-1",
      email: "user@example.test",
      name: "Test User",
    };
    next();
  };
  const errorHandler: ErrorRequestHandler = (
    _error,
    _request,
    response,
    _next,
  ) => {
    response.sendStatus(500);
  };
  const app = express();
  app.get(
    "/protected",
    attachUser,
    requirePermission("product:read", authorization),
    (_request, response) => {
      protectedHandlerReached = true;
      response.sendStatus(200);
    },
  );
  app.use(errorHandler);

  await withHttpServer(app, async (url) => {
    const response = await fetch(`${url}/protected`);
    assert.equal(response.status, 500);
  });

  assert.equal(protectedHandlerReached, false);
});

test("RBAC-14: Invalid signature, issuer, audience, subject, expiry, or session return 401", async () => {
  const { CompactSign, exportJWK, generateKeyPair, SignJWT } = await import("jose");
  const { privateKey, publicKey } = await generateKeyPair("EdDSA");
  const otherKeyPair = await generateKeyPair("EdDSA");
  const jwk = await exportJWK(publicKey);
  const issuer = "http://auth.test";
  const audience = "stockpilot360-test";
  const jwksServer = createServer((_request, response) => {
    response.setHeader("content-type", "application/json");
    response.end(
      JSON.stringify({
        keys: [{ ...jwk, kid: "rbac-test-key", alg: "EdDSA", use: "sig" }],
      }),
    );
  });
  await listen(jwksServer);
  const jwksAddress = jwksServer.address();
  assert.ok(jwksAddress && typeof jwksAddress !== "string");

  const verifier = createJWTVerifier({
    jwksUrl: `http://127.0.0.1:${jwksAddress.port}/api/auth/jwks`,
    issuer,
    audience,
  });
  const authenticator = createAuthenticate(
    verifier,
    async (id) =>
      id === "existing-user"
        ? { id, email: "user@example.test", name: "Test User" }
        : null,
    async (sessionId, userId) =>
      sessionId === "active-session" && userId === "existing-user",
  );
  const app = express();
  app.get(
    "/profile",
    authenticator,
    (_request, response) => response.sendStatus(200),
  );

  try {
    await withHttpServer(app, async (url) => {
      const missingHeaderResponse = await fetch(`${url}/profile`);
      assert.equal(missingHeaderResponse.status, 401);

      const invalidResponse = await fetch(`${url}/profile`, {
        headers: { authorization: "Bearer malformed-token" },
      });
      assert.equal(invalidResponse.status, 401);

      const now = Math.floor(Date.now() / 1000);
      const claims = (
        tokenIssuer: string,
        tokenAudience: string,
        sessionId = "active-session",
      ) =>
        new SignJWT({ sid: sessionId })
          .setProtectedHeader({ alg: "EdDSA", kid: "rbac-test-key" })
          .setIssuer(tokenIssuer)
          .setAudience(tokenAudience)
          .setSubject("existing-user")
          .setIssuedAt(now)
          .setExpirationTime(now + 60);

      const invalidSignatureToken = await claims(issuer, audience)
        .sign(otherKeyPair.privateKey);
      const invalidSignatureResponse = await fetch(`${url}/profile`, {
        headers: { authorization: `Bearer ${invalidSignatureToken}` },
      });
      assert.equal(invalidSignatureResponse.status, 401);

      const invalidIssuerToken = await claims("http://wrong-issuer.test", audience)
        .sign(privateKey);
      const invalidIssuerResponse = await fetch(`${url}/profile`, {
        headers: { authorization: `Bearer ${invalidIssuerToken}` },
      });
      assert.equal(invalidIssuerResponse.status, 401);

      const invalidAudienceToken = await claims(issuer, "wrong-audience")
        .sign(privateKey);
      const invalidAudienceResponse = await fetch(`${url}/profile`, {
        headers: { authorization: `Bearer ${invalidAudienceToken}` },
      });
      assert.equal(invalidAudienceResponse.status, 401);

      const expiredToken = await new SignJWT({ sid: "active-session" })
        .setProtectedHeader({ alg: "EdDSA", kid: "rbac-test-key" })
        .setIssuer(issuer)
        .setAudience(audience)
        .setSubject("user-1")
        .setIssuedAt(now - 60)
        .setExpirationTime(now - 30)
        .sign(privateKey);
      const expiredResponse = await fetch(`${url}/profile`, {
        headers: { authorization: `Bearer ${expiredToken}` },
      });
      assert.equal(expiredResponse.status, 401);

      const noExpiryToken = await new SignJWT({ sid: "active-session" })
        .setProtectedHeader({ alg: "EdDSA", kid: "rbac-test-key" })
        .setIssuer(issuer)
        .setAudience(audience)
        .setSubject("existing-user")
        .setIssuedAt(now)
        .sign(privateKey);
      const noExpiryResponse = await fetch(`${url}/profile`, {
        headers: { authorization: `Bearer ${noExpiryToken}` },
      });
      assert.equal(noExpiryResponse.status, 401);

      const invalidSubjectToken = await new CompactSign(
        new TextEncoder().encode(
          JSON.stringify({
            iss: issuer,
            aud: audience,
            sub: 42,
            sid: "active-session",
            iat: now,
            exp: now + 60,
          }),
        ),
      )
        .setProtectedHeader({ alg: "EdDSA", kid: "rbac-test-key" })
        .sign(privateKey);
      const invalidSubjectResponse = await fetch(`${url}/profile`, {
        headers: { authorization: `Bearer ${invalidSubjectToken}` },
      });
      assert.equal(invalidSubjectResponse.status, 401);

      const whitespaceSubjectToken = await new SignJWT({ sid: "active-session" })
        .setProtectedHeader({ alg: "EdDSA", kid: "rbac-test-key" })
        .setIssuer(issuer)
        .setAudience(audience)
        .setSubject("   ")
        .setIssuedAt(now)
        .setExpirationTime(now + 60)
        .sign(privateKey);
      const whitespaceSubjectResponse = await fetch(`${url}/profile`, {
        headers: { authorization: `Bearer ${whitespaceSubjectToken}` },
      });
      assert.equal(whitespaceSubjectResponse.status, 401);

      const validToken = await new SignJWT({ sid: "active-session" })
        .setProtectedHeader({ alg: "EdDSA", kid: "rbac-test-key" })
        .setIssuer(issuer)
        .setAudience(audience)
        .setSubject("deleted-user")
        .setIssuedAt(now)
        .setExpirationTime(now + 60)
        .sign(privateKey);
      const missingUserResponse = await fetch(`${url}/profile`, {
        headers: { authorization: `Bearer ${validToken}` },
      });
      assert.equal(missingUserResponse.status, 401);

      const revokedSessionToken = await claims(
        issuer,
        audience,
        "revoked-session",
      ).sign(privateKey);
      const revokedSessionResponse = await fetch(`${url}/profile`, {
        headers: { authorization: `Bearer ${revokedSessionToken}` },
      });
      assert.equal(revokedSessionResponse.status, 401);

      const missingSessionToken = await new SignJWT({})
        .setProtectedHeader({ alg: "EdDSA", kid: "rbac-test-key" })
        .setIssuer(issuer)
        .setAudience(audience)
        .setSubject("existing-user")
        .setIssuedAt(now)
        .setExpirationTime(now + 60)
        .sign(privateKey);
      const missingSessionResponse = await fetch(`${url}/profile`, {
        headers: { authorization: `Bearer ${missingSessionToken}` },
      });
      assert.equal(missingSessionResponse.status, 401);

      const whitespaceSessionToken = await new SignJWT({ sid: "   " })
        .setProtectedHeader({ alg: "EdDSA", kid: "rbac-test-key" })
        .setIssuer(issuer)
        .setAudience(audience)
        .setSubject("existing-user")
        .setIssuedAt(now)
        .setExpirationTime(now + 60)
        .sign(privateKey);
      const whitespaceSessionResponse = await fetch(`${url}/profile`, {
        headers: { authorization: `Bearer ${whitespaceSessionToken}` },
      });
      assert.equal(whitespaceSessionResponse.status, 401);

      const existingUserToken = await new SignJWT({ sid: "active-session" })
        .setProtectedHeader({ alg: "EdDSA", kid: "rbac-test-key" })
        .setIssuer(issuer)
        .setAudience(audience)
        .setSubject("existing-user")
        .setIssuedAt(now)
        .setExpirationTime(now + 60)
        .sign(privateKey);
      const authenticatedResponse = await fetch(`${url}/profile`, {
        headers: { authorization: `Bearer ${existingUserToken}` },
      });
      assert.equal(authenticatedResponse.status, 200);
    });
  } finally {
    await close(jwksServer);
  }
});

async function withHttpServer(
  app: express.Express,
  callback: (url: string) => Promise<void>,
): Promise<void> {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");

  try {
    await callback(`http://127.0.0.1:${address.port}`);
  } finally {
    await close(server);
  }
}

async function listen(server: Server): Promise<void> {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
}

async function close(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    });
  });
}
