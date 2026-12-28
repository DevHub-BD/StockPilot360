import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authenticate";
import * as service from "../services/category.service";

function organizationId(request: AuthenticatedRequest, response: Response): string | null {
  const id = request.authorization?.organizationId;
  if (!id) { response.status(403).json({ success:false, message:"Organization permission required." }); return null; }
  return id;
}

export const categoryController = {
  create: async (req: AuthenticatedRequest, res: Response) => {
    const id = organizationId(req, res); if (!id) return;
    const category = await service.createCategory(id, req.user!.id, req.body);
    res.status(201).json({ success:true, category });
  },
  list: async (req: AuthenticatedRequest, res: Response) => {
    const id = organizationId(req, res); if (!id) return;
    res.status(200).json({ success:true, ...await service.listCategories(id, req.query as any) });
  },
  get: async (req: AuthenticatedRequest, res: Response) => {
    const id = organizationId(req, res); if (!id) return;
    const category = await service.getCategory(id, String(req.params.categoryId));
    if (!category) { res.status(404).json({ success:false, message:"Category not found." }); return; }
    res.status(200).json({ success:true, category });
  },
  update: async (req: AuthenticatedRequest, res: Response) => {
    const id = organizationId(req, res); if (!id) return;
    res.status(200).json({ success:true, category: await service.updateCategory(id, req.user!.id, String(req.params.categoryId), req.body) });
  },
  remove: async (req: AuthenticatedRequest, res: Response) => {
    const id = organizationId(req, res); if (!id) return;
    await service.deleteCategory(id, req.user!.id, String(req.params.categoryId));
    res.status(200).json({ success:true, message:"Category deleted." });
  },
};