"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_http_1 = require("node:http");
const node_events_1 = require("node:events");
const node_test_1 = require("node:test");
const express_1 = __importDefault(require("express"));
const authorization_1 = require("./authorization");
const authenticate_1 = require("../middleware/authenticate");
const authorize_1 = require("../middleware/authorize");
const jwt_1 = require("../lib/jwt");
function tenantAssignment(overrides = {}) {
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
(0, node_test_1.test)("RBAC-01: Viewer without product:delete is denied", () => {
    const decision = (0, authorization_1.evaluatePermission)(tenantAssignment({ roleCode: "VW" }), "product:delete");
    strict_1.default.equal(decision.allowed, false);
});
(0, node_test_1.test)("RBAC-02: Inventory Manager without purchase_order:create is denied", () => {
    const decision = (0, authorization_1.evaluatePermission)(tenantAssignment({ roleCode: "IM" }), "purchase_order:create");
    strict_1.default.equal(decision.allowed, false);
});
(0, node_test_1.test)("RBAC-03: Sales Manager without stock:adjust is denied", () => {
    const decision = (0, authorization_1.evaluatePermission)(tenantAssignment({ roleCode: "SM" }), "stock:adjust");
    strict_1.default.equal(decision.allowed, false);
});
(0, node_test_1.test)("RBAC-04: Procurement Officer without dispatch:create is denied", () => {
    const decision = (0, authorization_1.evaluatePermission)(tenantAssignment({ roleCode: "PO" }), "dispatch:create");
    strict_1.default.equal(decision.allowed, false);
});
(0, node_test_1.test)("RBAC-05: Finance Officer without product:update is denied", () => {
    const decision = (0, authorization_1.evaluatePermission)(tenantAssignment({ roleCode: "FO" }), "product:update");
    strict_1.default.equal(decision.allowed, false);
});
(0, node_test_1.test)("RBAC-06: Self-approval policy is not enabled", { skip: "D-16 requires approval of SoD enablement and thresholds." }, () => { });
(0, node_test_1.test)("RBAC-07: A role manager cannot grant permissions they do not hold", () => {
    strict_1.default.equal((0, authorization_1.canGrantPermissions)(["product:read", "stock:read"], ["product:read", "role:manage"]), false);
    strict_1.default.equal((0, authorization_1.canGrantPermissions)(["product:read", "stock:read"], ["stock:read"]), true);
});
(0, node_test_1.test)("RBAC-08: A tenant role cannot use a platform permission", () => {
    const decision = (0, authorization_1.evaluatePermission)(tenantAssignment({
        permissionKeys: ["platform:analytics_read"],
    }), "platform:analytics_read");
    strict_1.default.deepEqual(decision, {
        allowed: false,
        reason: "PLATFORM_PERMISSION_ON_TENANT",
        organizationId: "tenant-a",
    });
});
(0, node_test_1.test)("RBAC-09: A platform role cannot use tenant business permissions", () => {
    const decision = (0, authorization_1.evaluatePermission)(tenantAssignment({
        roleCode: "SA",
        roleScope: "PLATFORM",
        assignmentScope: "PLATFORM",
        organizationId: null,
        membershipOrganizationId: null,
        permissionKeys: ["product:read"],
    }), "product:read");
    strict_1.default.equal(decision.allowed, false);
    strict_1.default.equal(decision.allowed ? null : decision.reason, "TENANT_PERMISSION_ON_PLATFORM");
    const tenantScopedSa = (0, authorization_1.evaluatePermission)(tenantAssignment({ roleCode: "SA", permissionKeys: ["organisation:read"] }), "organisation:read");
    strict_1.default.equal(tenantScopedSa.allowed, false);
    strict_1.default.equal(tenantScopedSa.allowed ? null : tenantScopedSa.reason, "ROLE_SCOPE_MISMATCH");
});
(0, node_test_1.test)("RBAC-10: A client-supplied different organization is denied", () => {
    const decision = (0, authorization_1.evaluatePermission)(tenantAssignment({ permissionKeys: ["product:read"] }), "product:read", ["tenant-b"]);
    strict_1.default.equal(decision.allowed, false);
    strict_1.default.equal(decision.allowed ? null : decision.reason, "TENANT_CONTEXT_MISMATCH");
});
(0, node_test_1.test)("RBAC-11: An inactive or revoked role assignment is denied", () => {
    const inactive = (0, authorization_1.evaluatePermission)(tenantAssignment({
        roleActive: false,
        permissionKeys: ["product:read"],
    }), "product:read");
    const revoked = (0, authorization_1.evaluatePermission)(null, "product:read");
    strict_1.default.equal(inactive.allowed, false);
    strict_1.default.equal(revoked.allowed, false);
});
(0, node_test_1.test)("Express authorization denies role or owner mismatches like the dashboard", async () => {
    const mismatches = [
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
        const service = new authorization_1.AuthorizationService({
            findAssignment: async () => assignment,
            writePermissionDenial: async () => { },
        });
        const decision = await service.authorize("user-1", "product:read");
        strict_1.default.deepEqual(decision, {
            allowed: false,
            reason: "ROLE_ASSIGNMENT_MISMATCH",
            organizationId: "tenant-a",
        });
    }
});
(0, node_test_1.test)("Express authorization rejects a platform role assigned alongside tenant membership", async () => {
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
    const service = new authorization_1.AuthorizationService({
        findAssignment: async () => platformAssignment,
        writePermissionDenial: async () => { },
    });
    const decision = await service.authorize("user-1", "platform:analytics_read");
    strict_1.default.deepEqual(decision, {
        allowed: false,
        reason: "ROLE_ASSIGNMENT_MISMATCH",
        organizationId: null,
    });
});
(0, node_test_1.test)("RBAC-11b: Disabled-user rejection", { skip: "D-13 is unresolved; Better Auth User has no approved disabled status." }, () => { });
(0, node_test_1.test)("RBAC-12: A custom role receives only its selected permissions", () => {
    const customRole = tenantAssignment({
        roleCode: null,
        roleType: "CUSTOM",
        permissionKeys: ["product:read"],
    });
    strict_1.default.equal((0, authorization_1.evaluatePermission)(customRole, "product:read").allowed, true);
    strict_1.default.equal((0, authorization_1.evaluatePermission)(customRole, "product:delete").allowed, false);
});
(0, node_test_1.test)("RBAC-13: Removing or demoting the last Owner is blocked", () => {
    strict_1.default.throws(() => (0, authorization_1.assertOwnerRetained)("OW", null, 1), { name: "LastOwnerError" });
    strict_1.default.throws(() => (0, authorization_1.assertOwnerRetained)("OW", "OA", 1), { name: "LastOwnerError" });
    strict_1.default.doesNotThrow(() => (0, authorization_1.assertOwnerRetained)("OW", "OA", 2));
});
(0, node_test_1.test)("Permission denial is audited before returning 403", async () => {
    const audits = [];
    const repository = {
        findAssignment: async () => tenantAssignment({ permissionKeys: ["product:read"] }),
        writePermissionDenial: async (audit) => {
            audits.push({
                organizationId: audit.organizationId,
                reason: audit.reason,
            });
        },
    };
    const authorization = new authorization_1.AuthorizationService(repository);
    const attachUser = (request, _response, next) => {
        request.user = {
            id: "user-1",
            email: "user@example.test",
            name: "Test User",
        };
        next();
    };
    const app = (0, express_1.default)();
    app.get("/protected/:organizationId", attachUser, (0, authorize_1.requirePermission)("product:read", authorization), (_request, response) => response.sendStatus(204));
    await withHttpServer(app, async (url) => {
        const sameTenantResponse = await fetch(`${url}/protected/tenant-a`);
        strict_1.default.equal(sameTenantResponse.status, 204);
        const otherTenantResponse = await fetch(`${url}/protected/tenant-b`);
        strict_1.default.equal(otherTenantResponse.status, 403);
    });
    strict_1.default.deepEqual(audits, [
        { organizationId: "tenant-a", reason: "TENANT_CONTEXT_MISMATCH" },
    ]);
});
(0, node_test_1.test)("Permission denial audit failures are propagated without authorizing the request", async () => {
    let protectedHandlerReached = false;
    const repository = {
        findAssignment: async () => null,
        writePermissionDenial: async () => {
            throw new Error("Audit storage unavailable");
        },
    };
    const authorization = new authorization_1.AuthorizationService(repository);
    const attachUser = (request, _response, next) => {
        request.user = {
            id: "user-1",
            email: "user@example.test",
            name: "Test User",
        };
        next();
    };
    const errorHandler = (_error, _request, response, _next) => {
        response.sendStatus(500);
    };
    const app = (0, express_1.default)();
    app.get("/protected", attachUser, (0, authorize_1.requirePermission)("product:read", authorization), (_request, response) => {
        protectedHandlerReached = true;
        response.sendStatus(200);
    });
    app.use(errorHandler);
    await withHttpServer(app, async (url) => {
        const response = await fetch(`${url}/protected`);
        strict_1.default.equal(response.status, 500);
    });
    strict_1.default.equal(protectedHandlerReached, false);
});
(0, node_test_1.test)("RBAC-14: Invalid signature, issuer, audience, subject, expiry, or session return 401", async () => {
    const { CompactSign, exportJWK, generateKeyPair, SignJWT } = await import("jose");
    const { privateKey, publicKey } = await generateKeyPair("EdDSA");
    const otherKeyPair = await generateKeyPair("EdDSA");
    const jwk = await exportJWK(publicKey);
    const issuer = "http://auth.test";
    const audience = "stockpilot360-test";
    const jwksServer = (0, node_http_1.createServer)((_request, response) => {
        response.setHeader("content-type", "application/json");
        response.end(JSON.stringify({
            keys: [{ ...jwk, kid: "rbac-test-key", alg: "EdDSA", use: "sig" }],
        }));
    });
    await listen(jwksServer);
    const jwksAddress = jwksServer.address();
    strict_1.default.ok(jwksAddress && typeof jwksAddress !== "string");
    const verifier = (0, jwt_1.createJWTVerifier)({
        jwksUrl: `http://127.0.0.1:${jwksAddress.port}/api/auth/jwks`,
        issuer,
        audience,
    });
    const authenticator = (0, authenticate_1.createAuthenticate)(verifier, async (id) => id === "existing-user"
        ? { id, email: "user@example.test", name: "Test User" }
        : null, async (sessionId, userId) => sessionId === "active-session" && userId === "existing-user");
    const app = (0, express_1.default)();
    app.get("/profile", authenticator, (_request, response) => response.sendStatus(200));
    try {
        await withHttpServer(app, async (url) => {
            const missingHeaderResponse = await fetch(`${url}/profile`);
            strict_1.default.equal(missingHeaderResponse.status, 401);
            const invalidResponse = await fetch(`${url}/profile`, {
                headers: { authorization: "Bearer malformed-token" },
            });
            strict_1.default.equal(invalidResponse.status, 401);
            const now = Math.floor(Date.now() / 1000);
            const claims = (tokenIssuer, tokenAudience, sessionId = "active-session") => new SignJWT({ sid: sessionId })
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
            strict_1.default.equal(invalidSignatureResponse.status, 401);
            const invalidIssuerToken = await claims("http://wrong-issuer.test", audience)
                .sign(privateKey);
            const invalidIssuerResponse = await fetch(`${url}/profile`, {
                headers: { authorization: `Bearer ${invalidIssuerToken}` },
            });
            strict_1.default.equal(invalidIssuerResponse.status, 401);
            const invalidAudienceToken = await claims(issuer, "wrong-audience")
                .sign(privateKey);
            const invalidAudienceResponse = await fetch(`${url}/profile`, {
                headers: { authorization: `Bearer ${invalidAudienceToken}` },
            });
            strict_1.default.equal(invalidAudienceResponse.status, 401);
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
            strict_1.default.equal(expiredResponse.status, 401);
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
            strict_1.default.equal(noExpiryResponse.status, 401);
            const invalidSubjectToken = await new CompactSign(new TextEncoder().encode(JSON.stringify({
                iss: issuer,
                aud: audience,
                sub: 42,
                sid: "active-session",
                iat: now,
                exp: now + 60,
            })))
                .setProtectedHeader({ alg: "EdDSA", kid: "rbac-test-key" })
                .sign(privateKey);
            const invalidSubjectResponse = await fetch(`${url}/profile`, {
                headers: { authorization: `Bearer ${invalidSubjectToken}` },
            });
            strict_1.default.equal(invalidSubjectResponse.status, 401);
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
            strict_1.default.equal(whitespaceSubjectResponse.status, 401);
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
            strict_1.default.equal(missingUserResponse.status, 401);
            const revokedSessionToken = await claims(issuer, audience, "revoked-session").sign(privateKey);
            const revokedSessionResponse = await fetch(`${url}/profile`, {
                headers: { authorization: `Bearer ${revokedSessionToken}` },
            });
            strict_1.default.equal(revokedSessionResponse.status, 401);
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
            strict_1.default.equal(missingSessionResponse.status, 401);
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
            strict_1.default.equal(whitespaceSessionResponse.status, 401);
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
            strict_1.default.equal(authenticatedResponse.status, 200);
        });
    }
    finally {
        await close(jwksServer);
    }
});
async function withHttpServer(app, callback) {
    const server = app.listen(0, "127.0.0.1");
    await (0, node_events_1.once)(server, "listening");
    const address = server.address();
    strict_1.default.ok(address && typeof address !== "string");
    try {
        await callback(`http://127.0.0.1:${address.port}`);
    }
    finally {
        await close(server);
    }
}
async function listen(server) {
    server.listen(0, "127.0.0.1");
    await (0, node_events_1.once)(server, "listening");
}
async function close(server) {
    await new Promise((resolve, reject) => {
        server.close((error) => {
            if (error) {
                reject(error);
            }
            else {
                resolve();
            }
        });
    });
}
//# sourceMappingURL=authorization.test.js.map