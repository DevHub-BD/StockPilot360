"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authorizationService = exports.AuthorizationService = exports.LastOwnerError = void 0;
exports.isPlatformPermission = isPlatformPermission;
exports.evaluatePermission = evaluatePermission;
exports.canGrantPermissions = canGrantPermissions;
exports.assertOwnerRetained = assertOwnerRetained;
const prisma_1 = require("../lib/prisma");
const platformPermissionKeys = new Set([
    "organisation:suspend",
    "platform:organisation_read",
    "platform:suspend",
    "platform:plan_manage",
    "platform:analytics_read",
]);
const platformContextSharedKeys = new Set([
    "subscription:view",
    "subscription:manage",
]);
function isPlatformPermission(permissionKey) {
    return (platformPermissionKeys.has(permissionKey) ||
        permissionKey.startsWith("platform:"));
}
function evaluatePermission(assignment, permissionKey, suppliedOrganizationIds = []) {
    const deny = (reason) => ({
        allowed: false,
        reason,
        organizationId: assignment?.roleScope === "TENANT" ? assignment.organizationId : null,
    });
    if (!assignment) {
        return deny("NO_ROLE_ASSIGNMENT");
    }
    if (!assignment.roleActive) {
        return deny("ROLE_INACTIVE");
    }
    if (assignment.roleScope !== assignment.assignmentScope ||
        (assignment.roleScope === "PLATFORM" &&
            (assignment.roleType !== "SYSTEM" || assignment.roleCode !== "SA")) ||
        (assignment.roleCode === "SA" && assignment.roleScope !== "PLATFORM") ||
        (assignment.roleType === "CUSTOM" && assignment.roleCode !== null)) {
        return deny("ROLE_SCOPE_MISMATCH");
    }
    if (assignment.roleScope === "PLATFORM") {
        if (assignment.organizationId !== null) {
            return deny("INVALID_PLATFORM_CONTEXT");
        }
        if (!isPlatformPermission(permissionKey) &&
            !platformContextSharedKeys.has(permissionKey)) {
            return deny("TENANT_PERMISSION_ON_PLATFORM");
        }
        if (!assignment.permissionKeys.includes(permissionKey)) {
            return deny("MISSING_PERMISSION");
        }
        return {
            allowed: true,
            context: {
                roleCode: assignment.roleCode,
                roleType: assignment.roleType,
                scope: "PLATFORM",
                organizationId: null,
            },
        };
    }
    if (!assignment.organizationId ||
        assignment.membershipOrganizationId !== assignment.organizationId) {
        return deny("INVALID_TENANT_CONTEXT");
    }
    if (isPlatformPermission(permissionKey)) {
        return deny("PLATFORM_PERMISSION_ON_TENANT");
    }
    if (suppliedOrganizationIds.some((organizationId) => organizationId !== assignment.organizationId)) {
        return deny("TENANT_CONTEXT_MISMATCH");
    }
    if (!assignment.permissionKeys.includes(permissionKey)) {
        return deny("MISSING_PERMISSION");
    }
    return {
        allowed: true,
        context: {
            roleCode: assignment.roleCode,
            roleType: assignment.roleType,
            scope: "TENANT",
            organizationId: assignment.organizationId,
        },
    };
}
function canGrantPermissions(heldPermissionKeys, requestedPermissionKeys) {
    return requestedPermissionKeys.every((key) => heldPermissionKeys.includes(key));
}
class LastOwnerError extends Error {
    constructor() {
        super("The last Owner cannot be removed or demoted.");
        this.name = "LastOwnerError";
    }
}
exports.LastOwnerError = LastOwnerError;
function assertOwnerRetained(currentRoleCode, replacementRoleCode, activeOwnerCount) {
    if (currentRoleCode === "OW" &&
        replacementRoleCode !== "OW" &&
        activeOwnerCount <= 1) {
        throw new LastOwnerError();
    }
}
const prismaRbacRepository = {
    async findAssignment(userId) {
        const assignment = await (0, prisma_1.getPrismaClient)().userRole.findUnique({
            where: { userId },
            include: {
                role: {
                    include: {
                        rolePermissions: {
                            include: { permission: { select: { key: true } } },
                        },
                    },
                },
            },
        });
        if (!assignment) {
            return null;
        }
        const membership = await (0, prisma_1.getPrismaClient)().organizationMembership.findUnique({
            where: { userId },
            select: {
                organizationId: true,
                role: true,
                organization: { select: { ownerId: true } },
            },
        });
        return {
            userId: assignment.userId,
            roleCode: assignment.role.code,
            roleType: assignment.role.type,
            roleActive: assignment.role.isActive,
            roleScope: assignment.role.scope,
            assignmentScope: assignment.roleScope,
            organizationId: assignment.organizationId,
            membershipOrganizationId: membership?.organizationId ?? null,
            membershipRole: membership?.role ?? null,
            organizationOwnerId: membership?.organization.ownerId ?? null,
            permissionKeys: assignment.role.rolePermissions.map(({ permission }) => permission.key),
        };
    },
    async writePermissionDenial(audit) {
        await (0, prisma_1.getPrismaClient)().auditLog.create({
            data: {
                userId: audit.userId,
                organizationId: audit.organizationId,
                action: "permission.denied",
                permissionKey: audit.permissionKey,
                result: "DENIED",
                details: {
                    reason: audit.reason,
                    method: audit.method,
                    path: audit.path,
                },
            },
        });
    },
};
class AuthorizationService {
    repository;
    constructor(repository = prismaRbacRepository) {
        this.repository = repository;
    }
    async authorize(userId, permissionKey, suppliedOrganizationIds = []) {
        const assignment = await this.repository.findAssignment(userId);
        if (assignment &&
            assignment.roleScope === "PLATFORM" &&
            (assignment.membershipOrganizationId !== null ||
                assignment.membershipRole !== null)) {
            return {
                allowed: false,
                reason: "ROLE_ASSIGNMENT_MISMATCH",
                organizationId: null,
            };
        }
        if (assignment &&
            assignment.roleScope === "TENANT" &&
            (assignment.userId !== userId ||
                assignment.roleCode !== assignment.membershipRole ||
                (assignment.organizationOwnerId === assignment.userId &&
                    assignment.membershipRole !== "OW") ||
                (assignment.membershipRole === "OW" &&
                    assignment.organizationOwnerId !== assignment.userId))) {
            return {
                allowed: false,
                reason: "ROLE_ASSIGNMENT_MISMATCH",
                organizationId: assignment.organizationId,
            };
        }
        return evaluatePermission(assignment, permissionKey, suppliedOrganizationIds);
    }
    async auditPermissionDenial(audit) {
        await this.repository.writePermissionDenial(audit);
    }
}
exports.AuthorizationService = AuthorizationService;
exports.authorizationService = new AuthorizationService();
//# sourceMappingURL=authorization.js.map