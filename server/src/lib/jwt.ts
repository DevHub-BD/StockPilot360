import {
  createRemoteJWKSet,
  jwtVerify,
  type JWTPayload,
} from "jose";

export interface AuthPayload extends JWTPayload {
  sub: string;
  sid: string;
  exp: number;
  email?: string;
  name?: string;
}

export class JwtVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JwtVerificationError";
  }
}

export interface JWTVerifierConfig {
  jwksUrl: string;
  issuer: string;
  audience: string;
}

export function createJWTVerifier(
  config: JWTVerifierConfig,
): (token: string) => Promise<AuthPayload> {
  const jwks = createRemoteJWKSet(new URL(config.jwksUrl));

  return async (token) => {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: config.issuer,
      audience: config.audience,
      algorithms: ["EdDSA"],
    });

    if (
      typeof payload.sub !== "string" ||
      payload.sub.trim().length === 0 ||
      typeof payload.sid !== "string" ||
      payload.sid.trim().length === 0 ||
      typeof payload.exp !== "number"
    ) {
      throw new JwtVerificationError(
        "Invalid JWT subject, expiry, or session",
      );
    }

    return payload as AuthPayload;
  };
}

let cachedVerifierConfig: JWTVerifierConfig | undefined;
let cachedVerifier: ((token: string) => Promise<AuthPayload>) | undefined;

function getDefaultVerifier(): (token: string) => Promise<AuthPayload> {
  const authUrl =
    process.env.AUTH_URL ??
    process.env.BETTER_AUTH_URL ??
    "http://localhost:3000";
  const config: JWTVerifierConfig = {
    jwksUrl: process.env.AUTH_JWKS_URL ?? `${authUrl}/api/auth/jwks`,
    issuer: process.env.AUTH_ISSUER ?? authUrl,
    audience: process.env.AUTH_AUDIENCE ?? "stockpilot360-api",
  };

  if (
    !cachedVerifier ||
    !cachedVerifierConfig ||
    cachedVerifierConfig.jwksUrl !== config.jwksUrl ||
    cachedVerifierConfig.issuer !== config.issuer ||
    cachedVerifierConfig.audience !== config.audience
  ) {
    cachedVerifierConfig = config;
    cachedVerifier = createJWTVerifier(config);
  }

  return cachedVerifier;
}

export function verifyJWT(token: string): Promise<AuthPayload> {
  return getDefaultVerifier()(token);
}