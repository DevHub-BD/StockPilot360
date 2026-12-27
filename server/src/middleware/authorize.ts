import type { Request, RequestHandler } from "express";
import type { AuthenticatedRequest } from "./authenticate";
import {
  authorizationService,
  type AuthorizationService,
} from "../rbac/authorization";

function suppliedOrganizationIds(request: Request): string[] {
  const values: unknown[] = [
    request.params.organizationId,
    request.query.organizationId,
  ];

  if (
    request.body !== null &&
    typeof request.body === "object" &&
    !Array.isArray(request.body)
  ) {
    values.push(Reflect.get(request.body, "organizationId"));
  }

  return values.flatMap((value) => {
    if (typeof value === "string") {
      return [value];
    }
    if (Array.isArray(value)) {
      return value.filter((entry): entry is string => typeof entry === "string");
    }
    return [];
  });
}

export function requirePermission(
  permissionKey: string,
  service: AuthorizationService = authorizationService,
): RequestHandler {
  return async (request, response, next) => {
    const authenticatedRequest = request as AuthenticatedRequest;
    const userId = authenticatedRequest.user?.id;

    if (!userId) {
      response.status(401).json({
        success: false,
        code: "UNAUTHENTICATED",
        message: "Authentication required.",
      });
      return;
    }

    const decision = await service.authorize(
      userId,
      permissionKey,
      suppliedOrganizationIds(request),
    );

    if (!decision.allowed) {
      await service.auditPermissionDenial({
        userId,
        permissionKey,
        organizationId: decision.organizationId,
        reason: decision.reason,
        method: request.method,
        path: request.path,
      });

      response.status(403).json({
        success: false,
        code: "PERMISSION_DENIED",
        message: "You do not have permission to do this action.",
      });
      return;
    }

    authenticatedRequest.authorization = decision.context;
    next();
  };
}
