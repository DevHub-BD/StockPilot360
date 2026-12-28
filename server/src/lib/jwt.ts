import { SignJWT, jwtVerify, type JWTPayload } from "jose";

const DEFAULT_ACCESS_TOKEN_TTL_SECONDS = 900;
const MAX_ACCESS_TOKEN_TTL_SECONDS = 3600;

export interface AuthPayload extends JWTPayload {
  sub: string;
  sid: string;
}

export class JwtVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JwtVerificationError";
  }
}

function getJwtSettings() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("JWT_SECRET must be set to at least 32 bytes");
  }

  const configuredTtl = process.env.JWT_ACCESS_TTL_SECONDS;
  const ttl = configuredTtl
    ? Number(configuredTtl)
    : DEFAULT_ACCESS_TOKEN_TTL_SECONDS;

  if (
    !Number.isSafeInteger(ttl) ||
    ttl < 60 ||
    ttl > MAX_ACCESS_TOKEN_TTL_SECONDS
  ) {
    throw new Error(
      `JWT_ACCESS_TTL_SECONDS must be between 60 and ${MAX_ACCESS_TOKEN_TTL_SECONDS}`,
    );
  }

  return {
    key: new TextEncoder().encode(secret),
    issuer: process.env.JWT_ISSUER ?? "stockpilot360-api",
    audience: process.env.JWT_AUDIENCE ?? "stockpilot360-api",
    ttl,
  };
}

export function validateJwtConfiguration(): void {
  getJwtSettings();
}

export function getAccessTokenExpiration(now = Date.now()): Date {
  const { ttl } = getJwtSettings();
  return new Date(now + ttl * 1000);
}

export async function createAccessToken(
  userId: string,
  sessionId: string,
  expiresAt: Date,
): Promise<string> {
  const { key, issuer, audience } = getJwtSettings();
  const expiresAtSeconds = Math.floor(expiresAt.getTime() / 1000);

  if (expiresAtSeconds <= Math.floor(Date.now() / 1000)) {
    throw new Error("JWT expiration must be in the future");
  }

  return new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(userId)
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(expiresAtSeconds)
    .sign(key);
}

export async function verifyJWT(token: string): Promise<AuthPayload> {
  const { key, issuer, audience } = getJwtSettings();
  const { payload } = await jwtVerify(token, key, {
    issuer,
    audience,
    algorithms: ["HS256"],
  });

  if (
    typeof payload.sub !== "string" ||
    payload.sub.trim().length === 0 ||
    typeof payload.sid !== "string" ||
    payload.sid.trim().length === 0
  ) {
    throw new JwtVerificationError("Invalid JWT subject or session");
  }

  return payload as AuthPayload;
}