import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authenticate";
import * as reportingService from "../services/reporting.service";

export const dashboardController = {
  get: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organizationId = request.authorization?.organizationId;
    if (!organizationId) {
      response.status(403).json({
        success: false,
        message: "Organization permission required.",
      });
      return;
    }
    const dashboard = await reportingService.dashboard(organizationId);
    response.status(200).json({ success: true, dashboard });
  },
};
