import { randomUUID } from "node:crypto";
import { getPrismaClient } from "../lib/prisma";
import { ApiError } from "../utils/ApiError";

type Input={name:string;description?:string;parentId?:string;status?: "ACTIVE"| "INACTIVE"| "ARCHIVED"};

export function wouldCreateCategoryCycle(
  categoryId: string,
  parentId: string | undefined,
  parentLookup: (id: string) => string | null | undefined,
): boolean {
  if (!parentId) return false;
  if (categoryId === parentId) return true;
  let currentId: string | undefined = parentId;
  const visited = new Set<string>();
  while (currentId) {
    if (currentId === categoryId) return true;
    if (visited.has(currentId)) return true;
    visited.add(currentId);
    currentId = parentLookup(currentId) ?? undefined;
  }
  return false;
}

async function assertNoCycle(orgId:string, categoryId:string, parentId:string|undefined) {
  if(!parentId)return;
  if(categoryId===parentId) throw new ApiError(400,"A category cannot be its own parent.");
  const prisma=getPrismaClient();
  let currentId:string|undefined=parentId;
  while(currentId){
    if(currentId===categoryId) throw new ApiError(400,"Circular category relationships are not allowed.");
    const parent: { parentId: string | null } | null =
      await prisma.category.findFirst({
        where: { organizationId: orgId, id: currentId },
        select: { parentId: true },
      });
    if(!parent) throw new ApiError(404,"Parent category not found in this organization.");
    currentId=parent.parentId ?? undefined;
  }
}

export async function createCategory(orgId:string, actorId:string, input:Input){
  const prisma=getPrismaClient();
  try{return await prisma.$transaction(async tx=>{
    if(input.parentId){await assertNoCycle(orgId,"",input.parentId);}
    const category=await tx.category.create({data:{id:randomUUID(),organizationId:orgId,name:input.name,description:input.description,parentId:input.parentId,status:input.status??"ACTIVE"}});
    await tx.auditLog.create({data:{organizationId:orgId,userId:actorId,action:"category.create",permissionKey:"product:create",result:"SUCCESS",details:{categoryId:category.id}}});
    return category;
  });}catch(error){if(error && typeof error==="object"&&"code" in error&&error.code==="P2002")throw new ApiError(409,"A category with this name already exists.");throw error;}
}

export async function listCategories(orgId:string,query:{page:number;pageSize:number;search?:string;status?:string}) {
  const prisma=getPrismaClient();
  const where:any={organizationId:orgId};
  if(query.search)where.name={contains:query.search,mode:"insensitive"};
  if(query.status)where.status=query.status;
  const [categories,total]=await Promise.all([
    prisma.category.findMany({where,include:{parent:{select:{id:true,name:true}},children:{select:{id:true,name:true,status:true}},_count:{select:{products:true}}},orderBy:{name:"asc"},skip:(query.page-1)*query.pageSize,take:query.pageSize}),
    prisma.category.count({where}),
  ]);
  return {categories,pagination:{page:query.page,pageSize:query.pageSize,total,pages:Math.ceil(total/query.pageSize)}};
}

export async function getCategory(orgId:string,id:string){
  return getPrismaClient().category.findFirst({where:{organizationId:orgId,id},include:{parent:true,children:true,products:{select:{id:true,name:true,sku:true,status:true}},_count:{select:{products:true,children:true}}}});
}

export async function updateCategory(orgId:string,actorId:string,id:string,input:Partial<Input>) {
  const prisma=getPrismaClient();
  try{return await prisma.$transaction(async tx=>{
    const current=await tx.category.findFirst({where:{organizationId:orgId,id}});
    if(!current)throw new ApiError(404,"Category not found.");
    if(input.parentId!==undefined)await assertNoCycle(orgId,id,input.parentId);
    const category=await tx.category.update({where:{id},data:input});
    await tx.auditLog.create({data:{organizationId:orgId,userId:actorId,action:"category.update",permissionKey:"product:update",result:"SUCCESS",details:{categoryId:id,fields:Object.keys(input)}}});
    return category;
  });}catch(error){if(error&&typeof error==="object"&&"code" in error&&error.code==="P2002")throw new ApiError(409,"A category with this name already exists.");throw error;}
}

export async function deleteCategory(orgId:string,actorId:string,id:string){
  const prisma=getPrismaClient();
  return prisma.$transaction(async tx=>{
    const category=await tx.category.findFirst({where:{organizationId:orgId,id},include:{_count:{select:{products:true,children:true}}}});
    if(!category)throw new ApiError(404,"Category not found.");
    if(category._count.products>0)throw new ApiError(409,"Category cannot be deleted because products are assigned to it.");
    if(category._count.children>0)throw new ApiError(409,"Category cannot be deleted because child categories depend on it.");
    await tx.category.delete({where:{id}});
    await tx.auditLog.create({data:{organizationId:orgId,userId:actorId,action:"category.delete",permissionKey:"product:delete",result:"SUCCESS",details:{categoryId:id}}});
  });
}