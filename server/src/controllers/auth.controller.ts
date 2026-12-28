import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authenticate";
import {
  AuthError,
  authService,
  type AuthService,
} from "../services/auth.service";

export function createAuthController(service: AuthService = authService) {
  return {
    register: async (request: Request, response: Response): Promise<void> => {
      const result = await service.register(request.body);
      response.status(201).json({ success: true, ...result });
    },

    login: async (request: Request, response: Response): Promise<void> => {
      const result = await service.login(request.body);
      response.status(200).json({ success: true, ...result });
    },

    logout: async (
      request: AuthenticatedRequest,
      response: Response,
    ): Promise<void> => {
      if (!request.user || !request.payload?.sid) {
        throw new AuthError("Authentication required.", 401);
      }

      await service.logout(request.payload.sid, request.user.id);
      response.status(200).json({ success: true, message: "Logged out." });
    },

    currentUser: (
      request: AuthenticatedRequest,
      response: Response,
    ): void => {
      if (!request.user) {
        throw new AuthError("Authentication required.", 401);
      }

      response.status(200).json({ success: true, user: request.user });
    },
  };
}

export const authController = createAuthController();