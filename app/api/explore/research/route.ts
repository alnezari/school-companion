import {NextResponse} from "next/server";
import {supabaseServer} from "@/lib/supabase/server";
export const dynamic="force-dynamic";
const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store"}});
async function research(submit:boolean){try{const db=await supabaseServer();const {data:{user},error:authError}=await db.auth.getUser();if(authError||!user)return reply({error:"Unauthorized"},401);const {data,error}=await db.rpc("explore_research_request",{p_submit:submit});if(error)return reply({error:"Research request unavailable"},error.code==="42501"?403:500);return reply(data)}catch{return reply({error:"Research request unavailable"},503)}}
export async function GET(){return research(false)}
export async function POST(req:Request){if(req.headers.get("origin")!==new URL(req.url).origin)return reply({error:"Invalid origin"},403);return research(true)}
