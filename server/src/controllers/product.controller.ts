import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authenticate";
import * as service from "../services/product.service";

function organizationId(request: AuthenticatedRequest, response: Response): string | null {
  const id = request.authorization?.organizationId;
  if (!id) { response.status(403).json({ success:false, message:"Organization permission required." }); return null; }
  return id;
}

export const productController = {
  create: async (req: AuthenticatedRequest, res: Response) => {
    const organizationIdValue = organizationId(req, res); if (!organizationIdValue) return;
    const product = await service.createProduct(organizationIdValue, req.user!.id, req.body);
    res.status(201).json({ success:true, product });
  },
  list: async (req: AuthenticatedRequest, res: Response) => {
    const organizationIdValue = organizationId(req, res); if (!organizationIdValue) return;
    const result = await service.listProducts(organizationIdValue, req.query as any);
    res.status(200).json({ success:true, ...result });
  },
  get: async (req: AuthenticatedRequest, res: Response) => {
    const organizationIdValue = organizationId(req, res); if (!organizationIdValue) return;
    const product = await service.getProduct(organizationIdValue, String(req.params.productId));
    if (!product) { res.status(404).json({ success:false, message:"Product not found." }); return; }
    res.status(200).json({ success:true, product });
  },
  update: async (req: AuthenticatedRequest, res: Response) => {
    const organizationIdValue = organizationId(req, res); if (!organizationIdValue) return;
    const product = await service.updateProduct(organizationIdValue, req.user!.id, String(req.params.productId), req.body);
    res.status(200).json({ success:true, product });
  },
  archive: async (req: AuthenticatedRequest, res: Response) => {
    const organizationIdValue = organizationId(req, res); if (!organizationIdValue) return;
    const product = await service.archiveProduct(organizationIdValue, req.user!.id, String(req.params.productId));
    res.status(200).json({ success:true, product });
  },
};