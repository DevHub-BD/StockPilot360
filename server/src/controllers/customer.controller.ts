import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authenticate";
import * as service from "../services/customer.service";

function organizationId(request: AuthenticatedRequest, response: Response): string | null {
  const id = request.authorization?.organizationId;
  if (!id) { response.status(403).json({ success:false, message:"Organization permission required." }); return null; }
  return id;
}
export const customerController = {
  create: async (req: AuthenticatedRequest, res: Response) => { const id=organizationId(req,res); if(!id)return; res.status(201).json({success:true,customer:await service.createCustomer(id,req.user!.id,req.body)}); },
  list: async (req: AuthenticatedRequest, res: Response) => { const id=organizationId(req,res); if(!id)return; res.status(200).json({success:true,...await service.listCustomers(id,req.query as any)}); },
  get: async (req: AuthenticatedRequest, res: Response) => { const id=organizationId(req,res); if(!id)return; const customer=await service.getCustomer(id,String(req.params.customerId)); if(!customer){res.status(404).json({success:false,message:"Customer not found."});return;} res.status(200).json({success:true,customer}); },
  update: async (req: AuthenticatedRequest, res: Response) => { const id=organizationId(req,res); if(!id)return; res.status(200).json({success:true,customer:await service.updateCustomer(id,req.user!.id,String(req.params.customerId),req.body)}); },
};
