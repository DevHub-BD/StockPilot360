"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.JwtVerificationError = void 0;
exports.createJWTVerifier = createJWTVerifier;
exports.verifyJWT = verifyJWT;
const jose_1 = require("jose");
class JwtVerificationError extends Error {
    constructor(message) {
        super(message);
        this.name = "JwtVerificationError";
    }
}
exports.JwtVerificationError = JwtVerificationError;
function createJWTVerifier(config) {
    const jwks = (0, jose_1.createRemoteJWKSet)(new URL(config.jwksUrl));
    return async (token) => {
        const { payload } = await (0, jose_1.jwtVerify)(token, jwks, {
            issuer: config.issuer,
            audience: config.audience,
            algorithms: ["EdDSA"],
        });
        if (typeof payload.sub !== "string" ||
            payload.sub.trim().length === 0 ||
            typeof payload.sid !== "string" ||
            payload.sid.trim().length === 0 ||
            typeof payload.exp !== "number") {
            throw new JwtVerificationError("Invalid JWT subject, expiry, or session");
        }
        return payload;
    };
}
let cachedVerifierConfig;
let cachedVerifier;
function getDefaultVerifier() {
    const authUrl = process.env.AUTH_URL ??
        process.env.BETTER_AUTH_URL ??
        "http://localhost:3000";
    const config = {
        jwksUrl: process.env.AUTH_JWKS_URL ?? `${authUrl}/api/auth/jwks`,
        issuer: process.env.AUTH_ISSUER ?? authUrl,
        audience: process.env.AUTH_AUDIENCE ?? "stockpilot360-api",
    };
    if (!cachedVerifier ||
        !cachedVerifierConfig ||
        cachedVerifierConfig.jwksUrl !== config.jwksUrl ||
        cachedVerifierConfig.issuer !== config.issuer ||
        cachedVerifierConfig.audience !== config.audience) {
        cachedVerifierConfig = config;
        cachedVerifier = createJWTVerifier(config);
    }
    return cachedVerifier;
}
function verifyJWT(token) {
    return getDefaultVerifier()(token);
}
//# sourceMappingURL=jwt.js.map