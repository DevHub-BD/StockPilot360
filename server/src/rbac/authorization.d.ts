export type RoleScope = "PLATFORM" | "TENANT";
export type RoleType = "SYSTEM" | "CUSTOM";
export interface RoleAssignment {
    userId: string;
    roleCode: string | null;
    roleType: RoleType;
    roleActive: boolean;
    roleScope: RoleScope;
    assignmentScope: RoleScope;
    organizationId: string | null;
    membershipOrganizationId: string | null;
    membershipRole: string | null;
    organizationOwnerId: string | null;
    permissionKeys: readonly string[];
}
export interface AuthorizationContext {
    roleCode: string | null;
    roleType: RoleType;
    scope: RoleScope;
    organizationId: string | null;
}
export type AuthorizationDenialReason = "NO_ROLE_ASSIGNMENT" | "ROLE_INACTIVE" | "ROLE_ASSIGNMENT_MISMATCH" | "ROLE_SCOPE_MISMATCH" | "INVALID_PLATFORM_CONTEXT" | "INVALID_TENANT_CONTEXT" | "PLATFORM_PERMISSION_ON_TENANT" | "TENANT_PERMISSION_ON_PLATFORM" | "TENANT_CONTEXT_MISMATCH" | "MISSING_PERMISSION";
export type AuthorizationDecision = {
    allowed: true;
    context: AuthorizationContext;
} | {
    allowed: false;
    reason: AuthorizationDenialReason;
    organizationId: string | null;
};
export interface PermissionDenialAudit {
    userId: string;
    permissionKey: string;
    organizationId: string | null;
    reason: AuthorizationDenialReason;
    method: string;
    path: string;
}
export interface RbacRepository {
    findAssignment(userId: string): Promise<RoleAssignment | null>;
    writePermissionDenial(audit: PermissionDenialAudit): Promise<void>;
}
export declare function isPlatformPermission(permissionKey: string): boolean;
export declare function evaluatePermission(assignment: RoleAssignment | null, permissionKey: string, suppliedOrganizationIds?: readonly string[]): AuthorizationDecision;
export declare function canGrantPermissions(heldPermissionKeys: readonly string[], requestedPermissionKeys: readonly string[]): boolean;
export declare class LastOwnerError extends Error {
    constructor();
}
export declare function assertOwnerRetained(currentRoleCode: string | null, replacementRoleCode: string | null, activeOwnerCount: number): void;
export declare class AuthorizationService {
    private readonly repository;
    constructor(repository?: RbacRepository);
    authorize(userId: string, permissionKey: string, suppliedOrganizationIds?: readonly string[]): Promise<AuthorizationDecision>;
    auditPermissionDenial(audit: PermissionDenialAudit): Promise<void>;
}
export declare const authorizationService: AuthorizationService;
//# sourceMappingURL=authorization.d.ts.map