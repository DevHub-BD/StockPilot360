import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authenticate";
import * as service from "../services/supplier.service";

function organizationId(request: AuthenticatedRequest, response: Response): string | null {
  const id = request.authorization?.organizationId;
  if (!id) { response.status(403).json({ success:false, message:"Organization permission required." }); return null; }
  return id;
}
export const supplierController = {
  create: async (req: AuthenticatedRequest, res: Response) => { const id=organizationId(req,res); if(!id)return; res.status(201).json({success:true,supplier:await service.createSupplier(id,req.user!.id,req.body)}); },
  list: async (req: AuthenticatedRequest, res: Response) => { const id=organizationId(req,res); if(!id)return; res.status(200).json({success:true,...await service.listSuppliers(id,req.query as any)}); },
  get: async (req: AuthenticatedRequest, res: Response) => { const id=organizationId(req,res); if(!id)return; const supplier=await service.getSupplier(id,String(req.params.supplierId)); if(!supplier){res.status(404).json({success:false,message:"Supplier not found."});return;} res.status(200).json({success:true,supplier}); },
  update: async (req: AuthenticatedRequest, res: Response) => { const id=organizationId(req,res); if(!id)return; res.status(200).json({success:true,supplier:await service.updateSupplier(id,req.user!.id,String(req.params.supplierId),req.body)}); },
};