import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authenticate";
import * as reportingService from "../services/reporting.service";
import { auditLogQuerySchema } from "../validators/reporting.validator";

export const auditLogController = {
  list: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organizationId = request.authorization?.organizationId;
    if (!organizationId) {
      response.status(403).json({
        success: false,
        message: "Organization permission required.",
      });
      return;
    }
    const result = await reportingService.listAuditLogs(
      organizationId,
      auditLogQuerySchema.parse(request.query),
    );
    response.status(200).json({ success: true, ...result });
  },
};
