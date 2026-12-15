import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { z } from "zod";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
async function authorized(){
 const sb=await supabaseServer();const {data:{user},error}=await sb.auth.getUser();
 if(error||!user)return false;
 const {data,error:memberError}=await supabaseAdmin().from("family_members").select("user_id").eq("user_id",user.id).maybeSingle();
 return !memberError&&!!data;
}
function explore(){return supabaseAdmin();}
export async function GET(){
 try{if(!await authorized())return reply({error:"Unauthorized"},401);const db=explore();
 const {data,error}=await db.rpc("explore_catalog");
 if(error)return reply({error:"Could not load Explore"},500);
 return reply(data);
 }catch{return reply({error:"Explore server not configured or unavailable"},503);}
}
const input=z.object({provider_id:z.string().uuid(),status:z.enum(["undecided","shortlisted","parked","rejected"]).optional(),notes:z.string().max(4000).nullable().optional()}).strict();
export async function POST(req:Request){
 try{if(req.headers.get("origin")!==new URL(req.url).origin)return reply({error:"Invalid origin"},403);
 if(!await authorized())return reply({error:"Unauthorized"},401);
 const parsed=input.safeParse(await req.json());if(!parsed.success)return reply({error:"Invalid decision"},400);
 const {provider_id,...patch}=parsed.data;const db=explore();
 const {data,error}=await db.rpc("explore_save_decision",{p_provider:provider_id,p_patch:patch});
 if(error)return reply({error:"Could not save decision. Refresh and try again."},409);
 return reply(data);
 }catch{return reply({error:"Explore server unavailable"},503);}
}