import { randomBytes, scrypt as scryptCallback } from "node:crypto";

// Matches @better-auth/utils/password: scrypt N=16384, r=16, p=1, 64-byte key,
// stored as "<hex salt>:<hex key>".
const SCRYPT_OPTIONS = {
  N: 16384,
  r: 16,
  p: 1,
  maxmem: 128 * 16384 * 16 * 2,
};

function deriveKey(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scryptCallback(
      password.normalize("NFKC"),
      salt,
      64,
      SCRYPT_OPTIONS,
      (error, derivedKey) => (error ? reject(error) : resolve(derivedKey)),
    );
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = await deriveKey(password, salt);
  return `${salt}:${derived.toString("hex")}`;
}
