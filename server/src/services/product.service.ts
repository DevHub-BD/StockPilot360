import { randomUUID } from "node:crypto";
import { getPrismaClient } from "../lib/prisma";
import { ApiError } from "../utils/ApiError";

type ProductInput = {
  sku: string; name: string; description?: string; categoryId?: string;
  costPrice?: number | string; sellingPrice: number | string; reorderLevel?: number | string;
  status?: "ACTIVE"|"INACTIVE"|"ARCHIVED";
};

export function normalizeDecimal(value: number|string|undefined, fallback: number|string) {
  if (value === undefined) return String(fallback);
  if (typeof value === "number" && (!Number.isFinite(value) || value < 0)) throw new ApiError(400,"Monetary and quantity values must be non-negative.");
  if (typeof value === "string" && (!/^\d+(?:\.\d{1,3})?$/.test(value.trim()) || Number(value) < 0)) throw new ApiError(400,"Invalid decimal value.");
  return String(value);
}

function prismaError(error: unknown, code: string) {
  return error !== null && typeof error==="object" && "code" in error && error.code===code;
}

export async function createProduct(orgId: string, actorId: string, input: ProductInput) {
  const prisma=getPrismaClient();
  try {
    return await prisma.$transaction(async tx=>{
      if(input.categoryId){
        const category=await tx.category.findFirst({where:{organizationId:orgId,id:String(input.categoryId),status:{not:"ARCHIVED"}}});
        if(!category) throw new ApiError(404,"Category not found in this organization.");
      }
      const product=await tx.product.create({data:{
        id:randomUUID(),organizationId:orgId,sku:input.sku.toUpperCase(),name:input.name,
        description:input.description,categoryId:input.categoryId,status:input.status ?? "ACTIVE",
        costPrice:normalizeDecimal(input.costPrice,0),sellingPrice:normalizeDecimal(input.sellingPrice,0),
        reorderLevel:normalizeDecimal(input.reorderLevel,0),
      },include:{category:{select:{id:true,name:true}}}});
      await tx.auditLog.create({data:{organizationId:orgId,userId:actorId,action:"product.create",permissionKey:"product:create",result:"SUCCESS",details:{productId:product.id,sku:product.sku}}});
      return product;
    });
  } catch(error){ if(prismaError(error,"P2002")) throw new ApiError(409,"A product with this SKU already exists."); throw error; }
}

export async function listProducts(orgId:string, query:{page:number;pageSize:number;search?:string;categoryId?:string;status?:string}) {
  const prisma=getPrismaClient();
  const where:any={organizationId:orgId};
  if(query.search) where.OR=[{name:{contains:query.search,mode:"insensitive"}},{sku:{contains:query.search,mode:"insensitive"}}];
  if(query.categoryId) where.categoryId=query.categoryId;
  if(query.status) where.status=query.status;
  const [products,total]=await Promise.all([
    prisma.product.findMany({where,include:{category:{select:{id:true,name:true}}},orderBy:{createdAt:"desc"},skip:(query.page-1)*query.pageSize,take:query.pageSize}),
    prisma.product.count({where}),
  ]);
  return {products,pagination:{page:query.page,pageSize:query.pageSize,total,pages:Math.ceil(total/query.pageSize)}};
}

export async function getProduct(orgId:string, productId:string) {
  return getPrismaClient().product.findFirst({where:{organizationId:orgId,id:productId},include:{category:{select:{id:true,name:true}},inventory:{select:{id:true,quantity:true,reservedQuantity:true,warehouse:{select:{id:true,name:true,code:true,status:true}}}}}});
}

export async function updateProduct(orgId:string, actorId:string, productId:string, input:Partial<ProductInput>) {
  const prisma=getPrismaClient();
  try {
    return await prisma.$transaction(async tx=>{
      const current=await tx.product.findFirst({where:{organizationId:orgId,id:productId}});
      if(!current) throw new ApiError(404,"Product not found.");
      if(input.categoryId){
        const category=await tx.category.findFirst({where:{organizationId:orgId,id:input.categoryId,status:{not:"ARCHIVED"}}});
        if(!category) throw new ApiError(404,"Category not found in this organization.");
      }
      const data:any={};
      if(input.sku!==undefined)data.sku=input.sku.toUpperCase();
      if(input.name!==undefined)data.name=input.name;
      if(input.description!==undefined)data.description=input.description;
      if(input.categoryId!==undefined)data.categoryId=input.categoryId;
      if(input.status!==undefined)data.status=input.status;
      if(input.costPrice!==undefined)data.costPrice=normalizeDecimal(input.costPrice,0);
      if(input.sellingPrice!==undefined)data.sellingPrice=normalizeDecimal(input.sellingPrice,0);
      if(input.reorderLevel!==undefined)data.reorderLevel=normalizeDecimal(input.reorderLevel,0);
      const product=await tx.product.update({where:{id:productId},data,include:{category:{select:{id:true,name:true}}}});
      await tx.auditLog.create({data:{organizationId:orgId,userId:actorId,action:"product.update",permissionKey:"product:update",result:"SUCCESS",details:{productId,fields:Object.keys(input)}}});
      return product;
    });
  } catch(error){ if(prismaError(error,"P2002")) throw new ApiError(409,"A product with this SKU already exists."); throw error; }
}

export async function archiveProduct(orgId:string, actorId:string, productId:string) {
  const prisma=getPrismaClient();
  return prisma.$transaction(async tx=>{
    const current=await tx.product.findFirst({where:{organizationId:orgId,id:productId}});
    if(!current) throw new ApiError(404,"Product not found.");
    const product=await tx.product.update({where:{id:productId},data:{status:"ARCHIVED"}});
    await tx.auditLog.create({data:{organizationId:orgId,userId:actorId,action:"product.archive",permissionKey:"product:delete",result:"SUCCESS",details:{productId}}});
    return product;
  });
}