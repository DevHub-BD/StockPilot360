import { randomUUID } from "node:crypto";
import { getPrismaClient } from "../lib/prisma";
import { ApiError } from "../utils/ApiError";

type Input={name:string;email?:string;phone?:string;address?:string;status?: "ACTIVE"| "INACTIVE"| "ARCHIVED"};
function p2002(error:unknown){return error!==null&&typeof error==="object"&&"code" in error&&error.code==="P2002";}

export async function createSupplier(orgId:string,actorId:string,input:Input){
 const prisma=getPrismaClient();
 try{return await prisma.$transaction(async tx=>{
  const supplier=await tx.supplier.create({data:{id:randomUUID(),organizationId:orgId,...input}});
  await tx.auditLog.create({data:{organizationId:orgId,userId:actorId,action:"supplier.create",permissionKey:"supplier:manage",result:"SUCCESS",details:{supplierId:supplier.id}}});
  return supplier;
 });}catch(error){if(p2002(error))throw new ApiError(409,"A supplier with this name already exists.");throw error;}
}
export async function listSuppliers(orgId:string,query:{page:number;pageSize:number;search?:string;status?:string}) {
 const prisma=getPrismaClient(); const where:any={organizationId:orgId};
 if(query.search)where.OR=[{name:{contains:query.search,mode:"insensitive"}},{email:{contains:query.search,mode:"insensitive"}},{phone:{contains:query.search,mode:"insensitive"}}];
 if(query.status)where.status=query.status;
 const [suppliers,total]=await Promise.all([
  prisma.supplier.findMany({where,include:{_count:{select:{purchases:true}}},orderBy:{name:"asc"},skip:(query.page-1)*query.pageSize,take:query.pageSize}),
  prisma.supplier.count({where}),
 ]);
 return {suppliers,pagination:{page:query.page,pageSize:query.pageSize,total,pages:Math.ceil(total/query.pageSize)}};
}
export async function getSupplier(orgId:string,id:string){
 return getPrismaClient().supplier.findFirst({where:{organizationId:orgId,id},include:{purchases:{orderBy:{createdAt:"desc"},take:20,include:{_count:{select:{items:true}}}},_count:{select:{purchases:true}}}});
}
export async function updateSupplier(orgId:string,actorId:string,id:string,input:Partial<Input>) {
 const prisma=getPrismaClient();
 try{return await prisma.$transaction(async tx=>{
  const current=await tx.supplier.findFirst({where:{organizationId:orgId,id}});
  if(!current)throw new ApiError(404,"Supplier not found.");
  const supplier=await tx.supplier.update({where:{id},data:input});
  await tx.auditLog.create({data:{organizationId:orgId,userId:actorId,action:"supplier.update",permissionKey:"supplier:manage",result:"SUCCESS",details:{supplierId:id,fields:Object.keys(input)}}});
  return supplier;
 });}catch(error){if(p2002(error))throw new ApiError(409,"A supplier with this name already exists.");throw error;}
}