import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authenticate";
import { ApiError } from "../utils/ApiError";
import {
  inventoryFilterQuerySchema,
  inventoryListQuerySchema,
  inventoryMovementQuerySchema,
  stockAdjustmentSchema,
} from "../validators/inventory.validator";
import * as inventoryService from "../services/inventory.service";

function tenantId(request: AuthenticatedRequest, response: Response): string | null {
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

function sendUnauthorized(response: Response): void {
  response.status(401).json({ success: false, message: "Authentication required." });
}

export const inventoryController = {
  list: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organizationId = tenantId(request, response);
    if (!organizationId) return;
    const query = inventoryListQuerySchema.parse(request.query);
    const result = await inventoryService.listInventory(organizationId, query);
    response.status(200).json({ success: true, ...result });
  },

  summary: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organizationId = tenantId(request, response);
    if (!organizationId) return;
    const summary = await inventoryService.inventorySummary(organizationId);
    response.status(200).json({ success: true, summary });
  },

  product: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organizationId = tenantId(request, response);
    if (!organizationId) return;
    const inventory = await inventoryService.inventoryByProduct(
      organizationId,
      String(request.params.productId),
    );
    response.status(200).json({ success: true, inventory });
  },

  warehouse: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organizationId = tenantId(request, response);
    if (!organizationId) return;
    const query = inventoryFilterQuerySchema.parse(request.query);
    const result = await inventoryService.inventoryByWarehouse(
      organizationId,
      String(request.params.warehouseId),
      query,
    );
    response.status(200).json({ success: true, ...result });
  },

  lowStock: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organizationId = tenantId(request, response);
    if (!organizationId) return;
    const query = inventoryFilterQuerySchema.parse(request.query);
    const result = await inventoryService.listLowStock(organizationId, query);
    response.status(200).json({ success: true, ...result });
  },

  outOfStock: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organizationId = tenantId(request, response);
    if (!organizationId) return;
    const query = inventoryFilterQuerySchema.parse(request.query);
    const result = await inventoryService.listOutOfStock(organizationId, query);
    response.status(200).json({ success: true, ...result });
  },

  adjust: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organizationId = tenantId(request, response);
    if (!organizationId) return;
    if (!request.user) {
      sendUnauthorized(response);
      return;
    }
    const idempotencyKey = request.get("Idempotency-Key")?.trim();
    if (!idempotencyKey || idempotencyKey.length > 200) {
      throw new ApiError(400, "A valid Idempotency-Key header is required.");
    }
    const input = stockAdjustmentSchema.parse(request.body);
    const result = await inventoryService.adjustInventory(
      organizationId,
      request.user.id,
      input,
      idempotencyKey,
    );
    response.status(200).json({ success: true, ...result });
  },

  movements: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organizationId = tenantId(request, response);
    if (!organizationId) return;
    const query = inventoryMovementQuerySchema.parse(request.query);
    const result = await inventoryService.listStockMovements(organizationId, query);
    response.status(200).json({ success: true, ...result });
  },

  movement: async (request: AuthenticatedRequest, response: Response): Promise<void> => {
    const organizationId = tenantId(request, response);
    if (!organizationId) return;
    const movement = await inventoryService.getStockMovement(
      organizationId,
      String(request.params.movementId),
    );
    if (!movement) {
      response.status(404).json({ success: false, message: "Stock movement not found." });
      return;
    }
    response.status(200).json({ success: true, movement });
  },
};