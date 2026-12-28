import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authenticate";
import * as service from "../services/warehouse.service";

function organizationId(request: AuthenticatedRequest, response: Response): string | null {
  const id = request.authorization?.organizationId;
  if (!id) { response.status(403).json({ success:false, message:"Organization permission required." }); return null; }
  return id;
}
export const warehouseController = {
  create: async (req: AuthenticatedRequest, res: Response) => { const id=organizationId(req,res); if(!id)return; res.status(201).json({success:true,warehouse:await service.createWarehouse(id,req.user!.id,req.body)}); },
  list: async (req: AuthenticatedRequest, res: Response) => { const id=organizationId(req,res); if(!id)return; res.status(200).json({success:true,...await service.listWarehouses(id,req.query as any)}); },
  get: async (req: AuthenticatedRequest, res: Response) => { const id=organizationId(req,res); if(!id)return; const warehouse=await service.getWarehouse(id,String(req.params.warehouseId)); if(!warehouse){res.status(404).json({success:false,message:"Warehouse not found."});return;} res.status(200).json({success:true,warehouse}); },
  update: async (req: AuthenticatedRequest, res: Response) => { const id=organizationId(req,res); if(!id)return; res.status(200).json({success:true,warehouse:await service.updateWarehouse(id,req.user!.id,String(req.params.warehouseId),req.body)}); },
};