import { randomUUID } from "node:crypto";
import { getPrismaClient } from "../lib/prisma";
import { ApiError } from "../utils/ApiError";

type Input={code:string;name:string;address?:string;status?: "ACTIVE"| "INACTIVE"| "ARCHIVED"};
function p2002(error:unknown){return error!==null&&typeof error==="object"&&"code" in error&&error.code==="P2002";}

export async function createWarehouse(orgId:string,actorId:string,input:Input){
 const prisma=getPrismaClient();
 try{return await prisma.$transaction(async tx=>{
  const warehouse=await tx.warehouse.create({data:{id:randomUUID(),organizationId:orgId,code:input.code.toUpperCase(),name:input.name,address:input.address,status:input.status??"ACTIVE"}});
  await tx.auditLog.create({data:{organizationId:orgId,userId:actorId,action:"warehouse.create",permissionKey:"warehouse:manage",result:"SUCCESS",details:{warehouseId:warehouse.id}}});
  return warehouse;
 });}catch(error){if(p2002(error))throw new ApiError(409,"A warehouse with this code or name already exists.");throw error;}
}
export async function listWarehouses(orgId:string,query:{page:number;pageSize:number;search?:string;status?:string}) {
 const prisma=getPrismaClient(); const where:any={organizationId:orgId};
 if(query.search)where.OR=[{name:{contains:query.search,mode:"insensitive"}},{code:{contains:query.search,mode:"insensitive"}}];
 if(query.status)where.status=query.status;
 const [warehouses,total]=await Promise.all([
  prisma.warehouse.findMany({where,include:{_count:{select:{inventory:true}}},orderBy:{name:"asc"},skip:(query.page-1)*query.pageSize,take:query.pageSize}),
  prisma.warehouse.count({where}),
 ]);
 return {warehouses,pagination:{page:query.page,pageSize:query.pageSize,total,pages:Math.ceil(total/query.pageSize)}};
}
export async function getWarehouse(orgId:string,id:string){
 return getPrismaClient().warehouse.findFirst({where:{organizationId:orgId,id},include:{inventory:{include:{product:{select:{id:true,name:true,sku:true,status:true}}}},_count:{select:{inventory:true,stockMovements:true}}}});
}
export async function updateWarehouse(orgId:string,actorId:string,id:string,input:Partial<Input>){
 const prisma=getPrismaClient();
 try{return await prisma.$transaction(async tx=>{
  const current=await tx.warehouse.findFirst({where:{organizationId:orgId,id}});
  if(!current)throw new ApiError(404,"Warehouse not found.");
  const data:any={...input}; if(input.code!==undefined)data.code=input.code.toUpperCase();
  const warehouse=await tx.warehouse.update({where:{id},data});
  await tx.auditLog.create({data:{organizationId:orgId,userId:actorId,action:"warehouse.update",permissionKey:"warehouse:manage",result:"SUCCESS",details:{warehouseId:id,fields:Object.keys(input)}}});
  return warehouse;
 });}catch(error){if(p2002(error))throw new ApiError(409,"A warehouse with this code or name already exists.");throw error;}
}