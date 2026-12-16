import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {supabaseServer} from "@/lib/supabase/server";
import {SUPABASE_URL,SUPABASE_KEY} from "@/lib/supabase/env";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(req:Request){
 const sb=await supabaseServer();
 const {data:{user}}=await sb.auth.getUser();
 if(!user?.email)return NextResponse.json({error:"Sign in first."},{status:401});
 const {data:family,error}=await sb.from("family_members").select("user_id").eq("user_id",user.id).maybeSingle();
 if(error||!family)return NextResponse.json({error:"Family access required."},{status:403});
 const body=await req.json().catch(()=>null);
 if(typeof body?.password!=="string"||!body.password||body.password.length>1024)return NextResponse.json({error:"Enter your account password."},{status:400});
 const verifier=createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const result=await verifier.auth.signInWithPassword({email:user.email,password:body.password});
 if(result.error||result.data.user?.id!==user.id)return NextResponse.json({error:result.error?.status===429?"Too many attempts. Try again later.":"Incorrect password."},{status:result.error?.status===429?429:403});
 await verifier.auth.signOut({scope:"local"});
 return NextResponse.json({ok:true,userId:user.id},{headers:{"Cache-Control":"no-store"}});
}
