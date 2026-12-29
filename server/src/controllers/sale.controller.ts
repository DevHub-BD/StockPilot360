import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authenticate";
import { ApiError } from "../utils/ApiError";
import * as saleService from "../services/sale.service";
import {
  addSaleItemSchema,
  createSaleSchema,
  fulfillSaleSchema,
  saleListQuerySchema,
  updateSaleItemSchema,
  updateSaleSchema,
} from "../validators/sale.validator";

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

function actorId(request: AuthenticatedRequest, response: Response): string | null {
  if (!request.user) {
    response.status(401).json({ success: false, message: "Authentication required." });
    return null;
  }
  return request.user.id;
}

function requiredIdempotencyKey(request: AuthenticatedRequest): string {
  const key = request.get("Idempotency-Key")?.trim();
  if (!key || key.length > 200) {
    throw new ApiError(400, "A valid Idempotency-Key header is required.");
  }
  return key;
}

export const saleController = {
  create: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const sale = await saleService.createSale(
      organization,
      actor,
      createSaleSchema.parse(request.body),
    );
    response.status(201).json({ success: true, sale });
  },

  list: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    const result = await saleService.listSales(
      organization,
      saleListQuerySchema.parse(request.query),
    );
    response.status(200).json({ success: true, ...result });
  },

  summary: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    const summary = await saleService.getSalesSummary(organization);
    response.status(200).json({ success: true, summary });
  },

  get: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    const sale = await saleService.getSale(
      organization,
      String(request.params.saleId),
    );
    if (!sale) {
      response.status(404).json({ success: false, message: "Sale not found." });
      return;
    }
    response.status(200).json({ success: true, sale });
  },

  update: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const sale = await saleService.updateSale(
      organization,
      actor,
      String(request.params.saleId),
      updateSaleSchema.parse(request.body),
    );
    response.status(200).json({ success: true, sale });
  },

  addItem: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const sale = await saleService.addSaleItem(
      organization,
      actor,
      String(request.params.saleId),
      addSaleItemSchema.parse(request.body),
    );
    response.status(200).json({ success: true, sale });
  },

  updateItem: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const sale = await saleService.updateSaleItem(
      organization,
      actor,
      String(request.params.saleId),
      String(request.params.itemId),
      updateSaleItemSchema.parse(request.body),
    );
    response.status(200).json({ success: true, sale });
  },

  removeItem: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    await saleService.removeSaleItem(
      organization,
      actor,
      String(request.params.saleId),
      String(request.params.itemId),
    );
    response.status(200).json({ success: true });
  },

  confirm: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const sale = await saleService.confirmSale(
      organization,
      actor,
      String(request.params.saleId),
    );
    response.status(200).json({ success: true, sale });
  },

  fulfill: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    fulfillSaleSchema.parse(request.body);
    const result = await saleService.fulfillSale(
      organization,
      actor,
      String(request.params.saleId),
      requiredIdempotencyKey(request),
    );
    response.status(200).json({ success: true, ...result });
  },

  cancel: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const sale = await saleService.cancelSale(
      organization,
      actor,
      String(request.params.saleId),
    );
    response.status(200).json({ success: true, sale });
  },
};