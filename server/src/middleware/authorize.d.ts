import type { RequestHandler } from "express";
import { type AuthorizationService } from "../rbac/authorization";
export declare function requirePermission(permissionKey: string, service?: AuthorizationService): RequestHandler;
//# sourceMappingURL=authorize.d.ts.map