import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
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
function explore(){const key=process.env.EXPLORE_SERVER_KEY;if(!key)throw new Error("Explore server not configured");return createClient("https://ainuwasuvdodvljgzavv.supabase.co",key,{auth:{persistSession:false,autoRefreshToken:false}});}
export async function GET(){
 try{if(!await authorized())return reply({error:"Unauthorized"},401);const db=explore();
 const [p,a,d,f]=await Promise.all([db.from("providers").select("*"),db.from("activities").select("*"),db.from("family_decisions").select("*").is("activity_id",null),db.from("family_settings").select("child_dob,home_latitude,home_longitude").maybeSingle()]);
 if(p.error||a.error||d.error||f.error)return reply({error:"Could not load Explore"},500);
 return reply({places:p.data,activities:a.data,decisions:d.data,settings:f.data});
 }catch{return reply({error:"Explore server not configured or unavailable"},503);}
}
const input=z.object({provider_id:z.string().uuid(),status:z.enum(["undecided","shortlisted","parked","rejected"]).optional(),notes:z.string().max(4000).nullable().optional()}).strict();
export async function POST(req:Request){
 try{if(req.headers.get("origin")!==new URL(req.url).origin)return reply({error:"Invalid origin"},403);
 if(!await authorized())return reply({error:"Unauthorized"},401);
 const parsed=input.safeParse(await req.json());if(!parsed.success)return reply({error:"Invalid decision"},400);
 const {provider_id,...patch}=parsed.data;const db=explore();
 const {data:old,error:readError}=await db.from("family_decisions").select("id,seen_at").eq("provider_id",provider_id).is("activity_id",null).maybeSingle();
 if(readError)return reply({error:"Could not read decision"},500);
 const row={...patch,seen_at:old?.seen_at||new Date().toISOString(),updated_at:new Date().toISOString()};
 const result=old?await db.from("family_decisions").update(row).eq("id",old.id).select().single():await db.from("family_decisions").insert({provider_id,activity_id:null,...row}).select().single();
 if(result.error)return reply({error:"Could not save decision. Refresh and try again."},409);
 return reply(result.data);
 }catch{return reply({error:"Explore server unavailable"},503);}
}