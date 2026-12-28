import type { Request, Response, NextFunction } from "express";
import { errors } from "jose";
import { getPrismaClient } from "../lib/prisma";
import {
  JwtVerificationError,
  verifyJWT,
  type AuthPayload,
} from "../lib/jwt";
import type { AuthorizationContext } from "../rbac/authorization";

interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
}

export interface AuthenticatedRequest extends Request {
  payload?: AuthPayload;
  user?: AuthenticatedUser;
  authorization?: AuthorizationContext;
}

type JWTVerifier = (token: string) => Promise<AuthPayload>;
type UserLookup = (userId: string) => Promise<AuthenticatedUser | null>;
type ActiveSessionLookup = (
  sessionId: string,
  userId: string,
) => Promise<boolean>;

const findUser: UserLookup = async (userId) =>
  getPrismaClient().user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true },
  });

const hasActiveSession: ActiveSessionLookup = async (sessionId, userId) =>
  (await getPrismaClient().session.findFirst({
    where: {
      id: sessionId,
      userId,
      expiresAt: { gt: new Date() },
    },
    select: { id: true },
  })) !== null;

export function createAuthenticate(
  verifier: JWTVerifier = verifyJWT,
  userLookup: UserLookup = findUser,
  sessionLookup: ActiveSessionLookup = hasActiveSession,
) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const authHeader = req.headers.authorization;

      if (!authHeader?.startsWith("Bearer ")) {
        return res.status(401).json({
          success: false,
          message: "Authentication token required",
        });
      }

      const token = authHeader.slice("Bearer ".length).trim();

      if (!token) {
        return res.status(401).json({
          success: false,
          message: "Authentication token required",
        });
      }

      const payload = await verifier(token);
      const user = await userLookup(payload.sub);

      if (!user) {
        return res.status(401).json({
          success: false,
          message: "Invalid or expired token",
        });
      }

      if (!(await sessionLookup(payload.sid, payload.sub))) {
        return res.status(401).json({
          success: false,
          message: "Invalid or expired token",
        });
      }

      req.payload = payload;
      req.user = user;

      return next();
    } catch (error: unknown) {
      if (
        error instanceof JwtVerificationError ||
        error instanceof errors.JOSEError
      ) {
        return res.status(401).json({
          success: false,
          message: "Invalid or expired token",
        });
      }

      next(error);
    }
  };
}

export const authenticate = createAuthenticate();