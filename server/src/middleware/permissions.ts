import type { NextFunction, Request, Response } from "express";
import type { Permission } from "../lib/rbac";
import { recordDenied } from "../services/audit";

export function requirePermission(permission: Permission) {
  return async (
    request: Request,
    response: Response,
    next: NextFunction,
  ) => {
    if (!request.auth) {
      response.status(401).json({
        code: "UNAUTHORIZED",
        message: "Please sign in to continue.",
      });
      return;
    }

    if (!request.auth.permissions.includes(permission)) {
      try {
        await recordDenied(
          request,
          `${request.method} ${request.path}`,
          permission,
          { role: request.auth.role },
        );
      } catch (error) {
        next(error);
        return;
      }

      response.status(403).json({
        code: "PERMISSION_DENIED",
        message: "You do not have permission to perform this action.",
      });
      return;
    }

    next();
  };
}
