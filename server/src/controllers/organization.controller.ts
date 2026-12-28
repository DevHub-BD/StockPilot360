import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authenticate";
import {
  addOrganizationMember,
  assignOrganizationMemberRole,
  createCustomRole,
  createOrganization,
  findOrganizationForUser,
  findOrganizationMembers,
  findOrganizationRoles,
  findOrganizationsForUser,
  findPermissions,
  updateOrganization,
  updateCustomRolePermissions,
  removeOrganizationMember,
} from "../services/organization.service";

function sendUnauthorized(response: Response): void {
  response.status(401).json({
    success: false,
    message: "Authentication required.",
  });
}

function authorizedOrganizationId(
  request: AuthenticatedRequest,
  response: Response,
): string | null {
  const organizationId = request.authorization?.organizationId;
  if (!organizationId) {
    response.status(403).json({
      success: false,
      message: "Organization permission required.",
    });
    return null;
  }
  return organizationId;
}

export const organizationController = {
  create: async (
    request: AuthenticatedRequest,
    response: Response,
  ): Promise<void> => {
    if (!request.user) {
      sendUnauthorized(response);
      return;
    }

    const organization = await createOrganization(
      request.user.id,
      request.body,
    );
    response.status(201).json({ success: true, organization });
  },

  listMine: async (
    request: AuthenticatedRequest,
    response: Response,
  ): Promise<void> => {
    if (!request.user) {
      sendUnauthorized(response);
      return;
    }

    const organizations = await findOrganizationsForUser(request.user.id);
    response.status(200).json({ success: true, organizations });
  },

  getMine: async (
    request: AuthenticatedRequest,
    response: Response,
  ): Promise<void> => {
    if (!request.user) {
      sendUnauthorized(response);
      return;
    }

    const organizationId = request.params.organizationId;
    if (typeof organizationId !== "string") {
      response.status(400).json({
        success: false,
        message: "Invalid organization identifier.",
      });
      return;
    }

    const organization = await findOrganizationForUser(
      organizationId,
      request.user.id,
    );

    if (!organization) {
      response.status(404).json({
        success: false,
        message: "Organization not found.",
      });
      return;
    }

    response.status(200).json({ success: true, organization });
  },

  update: async (
    request: AuthenticatedRequest,
    response: Response,
  ): Promise<void> => {
    if (!request.user) {
      sendUnauthorized(response);
      return;
    }
    const organizationId = authorizedOrganizationId(request, response);
    if (!organizationId) {
      return;
    }

    const organization = await updateOrganization(
      request.user.id,
      organizationId,
      request.body,
    );
    response.status(200).json({ success: true, organization });
  },

  listMembers: async (
    request: AuthenticatedRequest,
    response: Response,
  ): Promise<void> => {
    const organizationId = authorizedOrganizationId(request, response);
    if (!organizationId) {
      return;
    }

    const members = await findOrganizationMembers(organizationId);
    response.status(200).json({ success: true, members });
  },

  listRoles: async (
    request: AuthenticatedRequest,
    response: Response,
  ): Promise<void> => {
    const organizationId = authorizedOrganizationId(request, response);
    if (!organizationId) {
      return;
    }

    const roles = await findOrganizationRoles(organizationId);
    response.status(200).json({ success: true, roles });
  },

  listPermissions: async (
    _request: AuthenticatedRequest,
    response: Response,
  ): Promise<void> => {
    const permissions = await findPermissions();
    response.status(200).json({ success: true, permissions });
  },

  addMember: async (
    request: AuthenticatedRequest,
    response: Response,
  ): Promise<void> => {
    if (!request.user) {
      sendUnauthorized(response);
      return;
    }
    const organizationId = authorizedOrganizationId(request, response);
    if (!organizationId) {
      return;
    }

    const member = await addOrganizationMember(
      request.user.id,
      organizationId,
      request.body.email,
      request.body.role,
    );
    response.status(201).json({ success: true, member });
  },

  removeMember: async (
    request: AuthenticatedRequest,
    response: Response,
  ): Promise<void> => {
    if (!request.user) {
      sendUnauthorized(response);
      return;
    }
    const organizationId = authorizedOrganizationId(request, response);
    const targetUserId = request.params.userId;
    if (!organizationId) {
      return;
    }
    if (typeof targetUserId !== "string") {
      response.status(400).json({
        success: false,
        message: "Invalid user identifier.",
      });
      return;
    }

    await removeOrganizationMember(
      request.user.id,
      organizationId,
      targetUserId,
    );
    response.status(204).end();
  },

  assignMemberRole: async (
    request: AuthenticatedRequest,
    response: Response,
  ): Promise<void> => {
    if (!request.user) {
      sendUnauthorized(response);
      return;
    }
    const organizationId = authorizedOrganizationId(request, response);
    const targetUserId = request.params.userId;
    if (!organizationId) {
      return;
    }
    if (typeof targetUserId !== "string") {
      response.status(400).json({
        success: false,
        message: "Invalid user identifier.",
      });
      return;
    }

    await assignOrganizationMemberRole(
      request.user.id,
      organizationId,
      targetUserId,
      request.body.roleId,
    );
    response.status(200).json({ success: true });
  },

  createRole: async (
    request: AuthenticatedRequest,
    response: Response,
  ): Promise<void> => {
    if (!request.user) {
      sendUnauthorized(response);
      return;
    }
    const organizationId = authorizedOrganizationId(request, response);
    if (!organizationId) {
      return;
    }

    const role = await createCustomRole(
      request.user.id,
      organizationId,
      request.body.name,
      request.body.permissionKeys,
    );
    response.status(201).json({ success: true, role });
  },

  updateRolePermissions: async (
    request: AuthenticatedRequest,
    response: Response,
  ): Promise<void> => {
    if (!request.user) {
      sendUnauthorized(response);
      return;
    }
    const organizationId = authorizedOrganizationId(request, response);
    const roleId = request.params.roleId;
    if (!organizationId) {
      return;
    }
    if (typeof roleId !== "string") {
      response.status(400).json({
        success: false,
        message: "Invalid role identifier.",
      });
      return;
    }

    await updateCustomRolePermissions(
      request.user.id,
      organizationId,
      roleId,
      request.body.permissionKeys,
    );
    response.status(200).json({ success: true });
  },
};