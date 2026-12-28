import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { getPrismaClient } from "../lib/prisma";
import {
  createAccessToken,
  getAccessTokenExpiration,
} from "../lib/jwt";
import { ApiError } from "../utils/ApiError";

const BCRYPT_ROUNDS = 12;
const PASSWORD_PROVIDER_ID = "password";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

interface AuthCredential {
  user: AuthUser;
  passwordHash: string | null;
}

export interface AuthRepository {
  findCredentialByEmail(email: string): Promise<AuthCredential | null>;
  createUserWithPassword(input: {
    id: string;
    email: string;
    name: string;
    passwordHash: string;
  }): Promise<AuthUser>;
  createSession(input: {
    id: string;
    userId: string;
    token: string;
    expiresAt: Date;
  }): Promise<void>;
  deleteSession(sessionId: string, userId: string): Promise<void>;
}

export class AuthError extends ApiError {
  constructor(
    message: string,
    statusCode: number,
  ) {
    super(statusCode, message);
    this.name = "AuthError";
  }
}

const prismaAuthRepository: AuthRepository = {
  async findCredentialByEmail(email) {
    const user = await getPrismaClient().user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        accounts: {
          where: { providerId: PASSWORD_PROVIDER_ID },
          select: { password: true },
          take: 1,
        },
      },
    });

    if (!user) {
      return null;
    }

    return {
      user: { id: user.id, email: user.email, name: user.name },
      passwordHash: user.accounts[0]?.password ?? null,
    };
  },

  async createUserWithPassword(input) {
    return getPrismaClient().$transaction(async (transaction) => {
        const user = await transaction.user.create({
          data: {
            id: input.id,
            email: input.email,
            name: input.name,
          },
          select: { id: true, email: true, name: true },
        });

        await transaction.account.create({
          data: {
            id: randomUUID(),
            accountId: user.id,
            providerId: PASSWORD_PROVIDER_ID,
            userId: user.id,
            password: input.passwordHash,
          },
        });

        return user;
      });
  },

  async createSession(input) {
    await getPrismaClient().session.create({ data: input });
  },

  async deleteSession(sessionId, userId) {
    await getPrismaClient().session.deleteMany({
      where: { id: sessionId, userId },
    });
  },
};

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error !== null &&
    typeof error === "object" &&
    "code" in error &&
    error.code === "P2002"
  );
}

export class AuthService {
  constructor(
    private readonly repository: AuthRepository = prismaAuthRepository,
    private readonly hash: (password: string) => Promise<string> = (password) =>
      bcrypt.hash(password, BCRYPT_ROUNDS),
    private readonly compare: (
      password: string,
      passwordHash: string,
    ) => Promise<boolean> = bcrypt.compare,
  ) {}

  async register(input: {
    email: string;
    name: string;
    password: string;
  }): Promise<{ user: AuthUser; token: string }> {
    const email = input.email.trim().toLowerCase();
    const passwordHash = await this.hash(input.password);
    let user: AuthUser;

    try {
      user = await this.repository.createUserWithPassword({
        id: randomUUID(),
        email,
        name: input.name.trim(),
        passwordHash,
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new AuthError("An account with this email already exists.", 409);
      }
      throw error;
    }

    return { user, token: await this.issueToken(user.id) };
  }

  async login(input: {
    email: string;
    password: string;
  }): Promise<{ user: AuthUser; token: string }> {
    const credential = await this.repository.findCredentialByEmail(
      input.email.trim().toLowerCase(),
    );

    if (
      !credential?.passwordHash ||
      !(await this.compare(input.password, credential.passwordHash))
    ) {
      throw new AuthError("Invalid email or password.", 401);
    }

    return {
      user: credential.user,
      token: await this.issueToken(credential.user.id),
    };
  }

  async logout(sessionId: string, userId: string): Promise<void> {
    await this.repository.deleteSession(sessionId, userId);
  }

  private async issueToken(userId: string): Promise<string> {
    const sessionId = randomUUID();
    const expiresAt = getAccessTokenExpiration();
    const token = await createAccessToken(userId, sessionId, expiresAt);

    await this.repository.createSession({
      id: sessionId,
      userId,
      token: randomUUID(),
      expiresAt,
    });

    return token;
  }
}

export const authService = new AuthService();