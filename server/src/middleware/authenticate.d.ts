import type { Request, Response, NextFunction } from "express";
import { type AuthPayload } from "../lib/jwt";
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
type ActiveSessionLookup = (sessionId: string, userId: string) => Promise<boolean>;
export declare function createAuthenticate(verifier?: JWTVerifier, userLookup?: UserLookup, sessionLookup?: ActiveSessionLookup): (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const authenticate: (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<Response<any, Record<string, any>> | undefined>;
export {};
//# sourceMappingURL=authenticate.d.ts.map