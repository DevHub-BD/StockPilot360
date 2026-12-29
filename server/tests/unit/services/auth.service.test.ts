import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcryptjs";
import {
  AuthError,
  AuthService,
  type AuthRepository,
  type AuthUser,
} from "../../../src/services/auth.service";
import { verifyJWT } from "../../../src/lib/jwt";

process.env.JWT_SECRET = "test-only-secret-that-is-at-least-32-bytes";

test("register stores a bcrypt hash and login issues a verifiable JWT", async () => {
  const users = new Map<string, { user: AuthUser; passwordHash: string }>();
  const sessions = new Map<string, { userId: string; expiresAt: Date }>();
  const repository: AuthRepository = {
    async findCredentialByEmail(email) {
      const match = [...users.values()].find(
        ({ user }) => user.email === email,
      );
      return match
        ? { user: match.user, passwordHash: match.passwordHash }
        : null;
    },
    async createUserWithPassword(input) {
      if ([...users.values()].some(({ user }) => user.email === input.email)) {
        throw { code: "P2002" };
      }
      const user = {
        id: input.id,
        email: input.email,
        name: input.name,
      };
      users.set(input.email, { user, passwordHash: input.passwordHash });
      return user;
    },
    async createSession(input) {
      sessions.set(input.id, {
        userId: input.userId,
        expiresAt: input.expiresAt,
      });
    },
    async deleteSession(sessionId, userId) {
      if (sessions.get(sessionId)?.userId === userId) {
        sessions.delete(sessionId);
      }
    },
  };
  const service = new AuthService(repository);
  const password = "stockpilot-secure-password";

  const registration = await service.register({
    name: "Test User",
    email: "  TEST@example.com ",
    password,
  });
  const stored = users.get("test@example.com");

  assert.ok(stored);
  assert.notEqual(stored.passwordHash, password);
  assert.match(stored.passwordHash, /^\$2[aby]\$/);
  assert.equal(await bcrypt.compare(password, stored.passwordHash), true);
  assert.equal(registration.user.email, "test@example.com");

  const claims = await verifyJWT(registration.token);
  assert.equal(claims.sub, registration.user.id);
  assert.ok(sessions.has(claims.sid));

  const login = await service.login({
    email: "TEST@example.com",
    password,
  });
  assert.equal(login.user.id, registration.user.id);
  await assert.rejects(
    service.login({ email: "test@example.com", password: "incorrect" }),
    AuthError,
  );

  await service.logout(claims.sid, claims.sub);
  assert.equal(sessions.has(claims.sid), false);
});

test("registration reports duplicate emails without replacing the original", async () => {
  const existingUser: AuthUser = {
    id: "existing-user",
    email: "existing@example.com",
    name: "Existing",
  };
  const repository: AuthRepository = {
    async findCredentialByEmail() {
      return null;
    },
    async createUserWithPassword() {
      throw { code: "P2002" };
    },
    async createSession() {},
    async deleteSession() {},
  };
  const service = new AuthService(repository);

  await assert.rejects(
    service.register({
      email: existingUser.email,
      name: existingUser.name,
      password: "stockpilot-secure-password",
    }),
    (error: unknown) =>
      error instanceof AuthError &&
      error.statusCode === 409 &&
      error.message.includes("already exists"),
  );
});
