import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authenticate";
import { ApiError } from "../utils/ApiError";
import * as transferService from "../services/transfer.service";
import {
  addTransferItemSchema,
  createTransferSchema,
  emptyTransferActionSchema,
  transferListQuerySchema,
  transferReceiptSchema,
  updateTransferItemSchema,
  updateTransferSchema,
} from "../validators/transfer.validator";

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

export const transferController = {
  create: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const transfer = await transferService.createTransfer(
      organization,
      actor,
      createTransferSchema.parse(request.body),
    );
    response.status(201).json({ success: true, transfer });
  },

  list: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    const result = await transferService.listTransfers(
      organization,
      transferListQuerySchema.parse(request.query),
    );
    response.status(200).json({ success: true, ...result });
  },

  get: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    if (!organization) return;
    const transfer = await transferService.getTransfer(
      organization,
      String(request.params.transferId),
    );
    if (!transfer) {
      response.status(404).json({ success: false, message: "Transfer not found." });
      return;
    }
    response.status(200).json({ success: true, transfer });
  },

  update: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const transfer = await transferService.updateTransfer(
      organization,
      actor,
      String(request.params.transferId),
      updateTransferSchema.parse(request.body),
    );
    response.status(200).json({ success: true, transfer });
  },

  addItem: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const transfer = await transferService.addTransferItem(
      organization,
      actor,
      String(request.params.transferId),
      addTransferItemSchema.parse(request.body),
    );
    response.status(200).json({ success: true, transfer });
  },

  updateItem: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const { quantity } = updateTransferItemSchema.parse(request.body);
    const transfer = await transferService.updateTransferItem(
      organization,
      actor,
      String(request.params.transferId),
      String(request.params.itemId),
      quantity,
    );
    response.status(200).json({ success: true, transfer });
  },

  removeItem: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    await transferService.removeTransferItem(
      organization,
      actor,
      String(request.params.transferId),
      String(request.params.itemId),
    );
    response.status(200).json({ success: true });
  },

  confirm: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const transfer = await transferService.confirmTransfer(
      organization,
      actor,
      String(request.params.transferId),
    );
    response.status(200).json({ success: true, transfer });
  },

  dispatch: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    emptyTransferActionSchema.parse(request.body);
    const result = await transferService.dispatchTransfer(
      organization,
      actor,
      String(request.params.transferId),
      requiredIdempotencyKey(request),
    );
    response.status(200).json({ success: true, ...result });
  },

  receive: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const result = await transferService.receiveTransfer(
      organization,
      actor,
      String(request.params.transferId),
      transferReceiptSchema.parse(request.body),
      requiredIdempotencyKey(request),
    );
    response.status(200).json({ success: true, ...result });
  },

  cancel: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organization = organizationId(request, response);
    const actor = actorId(request, response);
    if (!organization || !actor) return;
    const transfer = await transferService.cancelTransfer(
      organization,
      actor,
      String(request.params.transferId),
    );
    response.status(200).json({ success: true, transfer });
  },
};
