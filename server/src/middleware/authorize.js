"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requirePermission = requirePermission;
const authorization_1 = require("../rbac/authorization");
function suppliedOrganizationIds(request) {
    const values = [
        request.params.organizationId,
        request.query.organizationId,
    ];
    if (request.body !== null &&
        typeof request.body === "object" &&
        !Array.isArray(request.body)) {
        values.push(Reflect.get(request.body, "organizationId"));
    }
    return values.flatMap((value) => {
        if (typeof value === "string") {
            return [value];
        }
        if (Array.isArray(value)) {
            return value.filter((entry) => typeof entry === "string");
        }
        return [];
    });
}
function requirePermission(permissionKey, service = authorization_1.authorizationService) {
    return async (request, response, next) => {
        const authenticatedRequest = request;
        const userId = authenticatedRequest.user?.id;
        if (!userId) {
            response.status(401).json({
                success: false,
                code: "UNAUTHENTICATED",
                message: "Authentication required.",
            });
            return;
        }
        const decision = await service.authorize(userId, permissionKey, suppliedOrganizationIds(request));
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
//# sourceMappingURL=authorize.js.map