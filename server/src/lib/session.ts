import { createHmac, timingSafeEqual } from "node:crypto";
import { getPool } from "../config/db";

const SESSION_COOKIE_NAMES = [
  "__Secure-better-auth.session_token",
  "better-auth.session_token",
] as const;

function decodeCookieValue(value: string) {
  const unquoted = value.startsWith('"') && value.endsWith('"')
    ? value.slice(1, -1)
    : value;
  try {
    return decodeURIComponent(unquoted);
  } catch {
    return unquoted;
  }
}

export function getSessionCookieValue(cookieHeader: string | undefined) {
  if (!cookieHeader) return null;
  const cookies = new Map<string, string>();
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator <= 0) continue;
    const name = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (name) cookies.set(name, decodeCookieValue(value));
  }
  for (const name of SESSION_COOKIE_NAMES) {
    const value = cookies.get(name);
    if (value) return value;
  }
  return null;
}

export function getSessionTokenFromCookieValue(
  cookieValue: string,
  secret = process.env.BETTER_AUTH_SECRET ?? "",
) {
  const separator = cookieValue.lastIndexOf(".");
  if (separator <= 0 || separator >= cookieValue.length - 1) return null;
  const token = cookieValue.slice(0, separator);
  const signature = cookieValue.slice(separator + 1);
  if (!token) return null;

  if (secret) {
    if (signature.length !== 44 || !signature.endsWith("=")) return null;
    const expected = createHmac("sha256", secret).update(token).digest("base64");
    const expectedBuffer = Buffer.from(expected);
    const providedBuffer = Buffer.from(signature);
    if (
      expectedBuffer.length !== providedBuffer.length ||
      !timingSafeEqual(expectedBuffer, providedBuffer)
    ) {
      return null;
    }
  }

  return token;
}

export async function resolveSessionUserId(
  cookieHeader: string | undefined,
  secret?: string,
) {
  const cookieValue = getSessionCookieValue(cookieHeader);
  if (!cookieValue) return null;
  const token = getSessionTokenFromCookieValue(cookieValue, secret);
  if (!token) return null;

  const result = await getPool().query<{ userId: string }>(
    `SELECT "userId"
     FROM "session"
     WHERE token = $1 AND "expiresAt" > NOW()
     LIMIT 1`,
    [token],
  );
  return result.rows[0]?.userId ?? null;
}
