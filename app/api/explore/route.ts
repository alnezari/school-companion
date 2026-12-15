import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { z } from "zod";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
async function explore(){
 const sb=await supabaseServer();
 const {data:{user},error}=await sb.auth.getUser();
 return error||!user?null:sb;
}
export async function GET(){
 try{const db=await explore();if(!db)return reply({error:"Unauthorized"},401);
 const {data,error}=await db.rpc("explore_family_catalog");
 if(error)return reply({error:error.code==="42501"?"Unauthorized":"Could not load Explore"},error.code==="42501"?403:500);
 return reply(data);
 }catch{return reply({error:"Explore server not configured or unavailable"},503);}
}
const input=z.object({provider_id:z.string().uuid(),status:z.enum(["undecided","shortlisted","parked","rejected"]).optional(),notes:z.string().max(4000).nullable().optional()}).strict();
export async function POST(req:Request){
 try{if(req.headers.get("origin")!==new URL(req.url).origin)return reply({error:"Invalid origin"},403);
 const db=await explore();if(!db)return reply({error:"Unauthorized"},401);
 const parsed=input.safeParse(await req.json());if(!parsed.success)return reply({error:"Invalid decision"},400);
 const {provider_id,...patch}=parsed.data;
 const {data,error}=await db.rpc("explore_family_save_decision",{p_provider:provider_id,p_patch:patch});
 if(error)return reply({error:error.code==="42501"?"Unauthorized":"Could not save decision. Refresh and try again."},error.code==="42501"?403:409);
 return reply(data);
 }catch{return reply({error:"Explore server unavailable"},503);}
}