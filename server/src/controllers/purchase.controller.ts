import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authenticate";
import { ApiError } from "../utils/ApiError";
import {
  addPurchaseItemSchema,
  createPurchaseSchema,
  purchaseListQuerySchema,
  receivePurchaseSchema,
  updatePurchaseItemSchema,
  updatePurchaseSchema,
} from "../validators/purchase.validator";
import * as purchaseService from "../services/purchase.service";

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

export const purchaseController = {
  create: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const purchase = await purchaseService.createPurchase(
      organization,
      actor,
      createPurchaseSchema.parse(request.body),
    );
    response.status(201).json({ success: true, purchase });
  },

  list: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    const result = await purchaseService.listPurchases(
      organization,
      purchaseListQuerySchema.parse(request.query),
    );
    response.status(200).json({ success: true, ...result });
  },

  get: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    const purchase = await purchaseService.getPurchase(
      organization,
      String(request.params.purchaseId),
    );
    if (!purchase) {
      response.status(404).json({ success: false, message: "Purchase not found." });
      return;
    }
    response.status(200).json({ success: true, purchase });
  },

  update: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const purchase = await purchaseService.updatePurchase(
      organization,
      actor,
      String(request.params.purchaseId),
      updatePurchaseSchema.parse(request.body),
    );
    response.status(200).json({ success: true, purchase });
  },

  addItem: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const purchase = await purchaseService.addPurchaseItem(
      organization,
      actor,
      String(request.params.purchaseId),
      addPurchaseItemSchema.parse(request.body),
    );
    response.status(200).json({ success: true, purchase });
  },

  updateItem: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const purchase = await purchaseService.updatePurchaseItem(
      organization,
      actor,
      String(request.params.purchaseId),
      String(request.params.itemId),
      updatePurchaseItemSchema.parse(request.body),
    );
    response.status(200).json({ success: true, purchase });
  },

  removeItem: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    await purchaseService.removePurchaseItem(
      organization,
      actor,
      String(request.params.purchaseId),
      String(request.params.itemId),
    );
    response.status(200).json({ success: true });
  },

  confirm: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const purchase = await purchaseService.confirmPurchase(
      organization,
      actor,
      String(request.params.purchaseId),
    );
    response.status(200).json({ success: true, purchase });
  },

  cancel: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const purchase = await purchaseService.cancelPurchase(
      organization,
      actor,
      String(request.params.purchaseId),
    );
    response.status(200).json({ success: true, purchase });
  },

  receive: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const result = await purchaseService.receivePurchase(
      organization,
      actor,
      String(request.params.purchaseId),
      receivePurchaseSchema.parse(request.body),
      requiredIdempotencyKey(request),
    );
    response.status(200).json({ success: true, ...result });
  },

  receipts: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    const receipts = await purchaseService.listPurchaseReceipts(
      organization,
      String(request.params.purchaseId),
    );
    response.status(200).json({ success: true, receipts });
  },

  receipt: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    const receipt = await purchaseService.getPurchaseReceipt(
      organization,
      String(request.params.purchaseId),
      String(request.params.receiptId),
    );
    if (!receipt) {
      response.status(404).json({ success: false, message: "Purchase receipt not found." });
      return;
    }
    response.status(200).json({ success: true, receipt });
  },
};