import { randomUUID } from "node:crypto";
import { getPrismaClient } from "../lib/prisma";
import { ApiError } from "../utils/ApiError";

type Input={code:string;name:string;email?:string;phone?:string;address?:string;status?: "ACTIVE"| "INACTIVE"| "ARCHIVED"};
function p2002(error:unknown){return error!==null&&typeof error==="object"&&"code" in error&&error.code==="P2002";}

export async function createCustomer(orgId:string,actorId:string,input:Input){
 const prisma=getPrismaClient();
 try{return await prisma.$transaction(async tx=>{
  const customer=await tx.customer.create({data:{id:randomUUID(),organizationId:orgId,code:input.code.toUpperCase(),name:input.name,email:input.email,phone:input.phone,address:input.address,status:input.status??"ACTIVE"}});
  await tx.auditLog.create({data:{organizationId:orgId,userId:actorId,action:"customer.create",permissionKey:"sales_order:create",result:"SUCCESS",details:{customerId:customer.id}}});
  return customer;
 });}catch(error){if(p2002(error))throw new ApiError(409,"A customer with this code already exists.");throw error;}
}
export async function listCustomers(orgId:string,query:{page:number;pageSize:number;search?:string;status?:string}) {
 const prisma=getPrismaClient(); const where:any={organizationId:orgId};
 if(query.search)where.OR=[{name:{contains:query.search,mode:"insensitive"}},{code:{contains:query.search,mode:"insensitive"}},{email:{contains:query.search,mode:"insensitive"}}];
 if(query.status)where.status=query.status;
 const [customers,total]=await Promise.all([
  prisma.customer.findMany({where,include:{_count:{select:{sales:true}}},orderBy:{name:"asc"},skip:(query.page-1)*query.pageSize,take:query.pageSize}),
  prisma.customer.count({where}),
 ]);
 return {customers,pagination:{page:query.page,pageSize:query.pageSize,total,pages:Math.ceil(total/query.pageSize)}};
}
export async function getCustomer(orgId:string,id:string){
 return getPrismaClient().customer.findFirst({where:{organizationId:orgId,id},include:{sales:{orderBy:{createdAt:"desc"},take:20,include:{_count:{select:{items:true}}}},_count:{select:{sales:true}}}});
}
export async function updateCustomer(orgId:string,actorId:string,id:string,input:Partial<Input>) {
 const prisma=getPrismaClient();
 try{return await prisma.$transaction(async tx=>{
  const current=await tx.customer.findFirst({where:{organizationId:orgId,id}});
  if(!current)throw new ApiError(404,"Customer not found.");
  const data:any={...input};if(input.code!==undefined)data.code=input.code.toUpperCase();
  const customer=await tx.customer.update({where:{id},data});
  await tx.auditLog.create({data:{organizationId:orgId,userId:actorId,action:"customer.update",permissionKey:"sales_order:update",result:"SUCCESS",details:{customerId:id,fields:Object.keys(input)}}});
  return customer;
 });}catch(error){if(p2002(error))throw new ApiError(409,"A customer with this code already exists.");throw error;}
}
