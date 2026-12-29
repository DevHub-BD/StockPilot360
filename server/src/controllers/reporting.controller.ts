import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authenticate";
import * as reportingService from "../services/reporting.service";
import {
  financialReportQuerySchema,
  inventoryReportQuerySchema,
  purchasesReportQuerySchema,
  salesReportQuerySchema,
  transfersReportQuerySchema,
} from "../validators/reporting.validator";

function organizationId(
  request: AuthenticatedRequest,
  response: Response,
): string | null {
  const id = request.authorization?.organizationId;
  if (!id) {
    response.status(403).json({
      success: false,
      message: "Organization permission required.",
    });
    return null;
  }
  return id;
}

async function streamCsv(
  response: Response,
  organizationId: string,
  resource: reportingService.CsvExportResource,
): Promise<void> {
  response.setHeader("Content-Type", "text/csv; charset=utf-8");
  response.setHeader("Content-Disposition", `attachment; filename="${resource}.csv"`);
  try {
    await pipeline(
      Readable.from(reportingService.exportCsv(organizationId, resource), {
        objectMode: false,
      }),
      response,
    );
  } catch (error) {
    if (response.headersSent) {
      response.destroy(error instanceof Error ? error : new Error("CSV export failed."));
      return;
    }
    throw error;
  }
}

export const reportingController = {
  sales: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    const result = await reportingService.salesReport(
      organization,
      salesReportQuerySchema.parse(request.query),
    );
    response.status(200).json({ success: true, report: result });
  },

  purchases: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    const result = await reportingService.purchasesReport(
      organization,
      purchasesReportQuerySchema.parse(request.query),
    );
    response.status(200).json({ success: true, report: result });
  },

  inventory: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    const result = await reportingService.inventoryReport(
      organization,
      inventoryReportQuerySchema.parse(request.query),
    );
    response.status(200).json({ success: true, report: result });
  },

  transfers: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    const result = await reportingService.transfersReport(
      organization,
      transfersReportQuerySchema.parse(request.query),
    );
    response.status(200).json({ success: true, report: result });
  },

  financial: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    const result = await reportingService.financialReport(
      organization,
      financialReportQuerySchema.parse(request.query),
    );
    response.status(200).json({ success: true, report: result });
  },

  productsCsv: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    await streamCsv(response, organization, "products");
  },

  inventoryCsv: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    await streamCsv(response, organization, "inventory");
  },

  salesCsv: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    await streamCsv(response, organization, "sales");
  },

  purchasesCsv: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    await streamCsv(response, organization, "purchases");
  },

  transfersCsv: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    await streamCsv(response, organization, "transfers");
  },
};
