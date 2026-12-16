import {NextResponse, type NextRequest} from "next/server";
import {createHmac,timingSafeEqual} from "node:crypto";
import {createClient} from "@supabase/supabase-js";
import {supabaseServer} from "@/lib/supabase/server";
import {supabaseAdmin} from "@/lib/supabase/admin";
import {SUPABASE_URL,SUPABASE_KEY} from "@/lib/supabase/env";
import catalog from "@/lib/quest/catalog.json";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const badges=catalog.flatMap(c=>c.badges);
const cookie="quest_parent";
function reply(data:unknown,status=200){return NextResponse.json(data,{status,headers:{"Cache-Control":"no-store"}});}
function sign(value:string){const key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!key)throw Error("Missing server configuration");return createHmac("sha256",key).update("quest-parent-v1:"+value).digest("hex");}
function parent(req:NextRequest,id:string){const token=req.cookies.get(cookie)?.value??"";const [uid,expiry,mac]=token.split(".");if(uid!==id||!expiry||!mac||!Number.isFinite(Number(expiry))||Number(expiry)<Date.now())return false;const expected=sign(uid+"."+expiry);return mac.length===expected.length&&timingSafeEqual(Buffer.from(mac),Buffer.from(expected));}
async function familyUser(){const sb=await supabaseServer();const {data:{user}}=await sb.auth.getUser();if(!user)return null;const {data,error}=await sb.from("family_members").select("user_id").eq("user_id",user.id).maybeSingle();return error||!data?null:user;}
export async function GET(req:NextRequest){try{const user=await familyUser();if(!user)return reply({error:"Family access required."},403);const {data,error}=await supabaseAdmin().from("quest_progress").select("badge_id,checked,status,earned_at,content_version");if(error)return reply({error:"Progress storage is unavailable."},503);return reply({progress:Object.fromEntries((data??[]).map(r=>[r.badge_id,r])),parent:parent(req,user.id)});}catch{return reply({error:"Quest is unavailable."},503);}}
export async function POST(req:NextRequest){try{
 if(req.headers.get("origin")!==req.nextUrl.origin)return reply({error:"Invalid request origin."},403);
 const user=await familyUser();if(!user)return reply({error:"Family access required."},403);
 const body=await req.json().catch(()=>null);
 if(body?.action==="lock"){const res=reply({ok:true});res.cookies.set(cookie,"",{path:"/api/quest",maxAge:0,httpOnly:true,sameSite:"strict",secure:process.env.NODE_ENV==="production"});return res;}
 if(body?.action==="unlock"){
  if(!user.email||typeof body.password!=="string"||!body.password||body.password.length>1024)return reply({error:"Enter your account password."},400);
  const verifier=createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const result=await verifier.auth.signInWithPassword({email:user.email,password:body.password});
  if(result.error||result.data.user?.id!==user.id)return reply({error:"Unable to unlock."},result.error?.status===429?429:403);
  await verifier.auth.signOut({scope:"local"});
  const value=user.id+"."+(Date.now()+3600000);const res=reply({ok:true,userId:user.id});res.cookies.set(cookie,value+"."+sign(value),{path:"/api/quest",httpOnly:true,sameSite:"strict",secure:process.env.NODE_ENV==="production",maxAge:3600});return res;
 }
 const badge=badges.find(b=>b.id===body?.badgeId);if(!badge)return reply({error:"Badge not found."},404);
 const table=supabaseAdmin().from("quest_progress");const {data:old,error}=await table.select("*").eq("badge_id",badge.id).maybeSingle();if(error)return reply({error:"Progress storage unavailable."},503);
 if(old?.status==="earned")return reply({error:"Earned badges cannot be changed."},409);
 if(body.action==="cancel"){if(!old)return reply({ok:true});if(old.status!=="in_progress")return reply({error:"Only unfinished adventures can be cancelled."},409);const {data,error}=await table.delete().eq("badge_id",badge.id).eq("updated_at",old.updated_at).select("badge_id").maybeSingle();if(error||!data)return reply({error:"Progress changed. Reload and try again."},409);return reply({ok:true});}
 if(["toggle","toggle_batch","complete_mission","start"].includes(body.action)&&!old){const {data:other,error}=await table.select("badge_id").in("status",["in_progress","awaiting_review"]).neq("badge_id",badge.id).limit(1);if(error)return reply({error:"Unable to check your adventure."},503);if(other?.length)return reply({error:"Finish or cancel your current adventure first."},409);}

 if(old&&old.content_version!==badge.content_version)return reply({error:"This badge has a newer version. Parent review required."},409);
 const allowed=badge.requirements.map(r=>r.id);let checked:string[]=old?.checked??[];let status:string=old?.status??"in_progress";let earned_at:string|null=null;
 if(body.action==="start"){if(old)return reply({progress:old});}
 else if(body.action==="toggle"){if(status!=="in_progress"||typeof body.requirementId!=="string"||!allowed.includes(body.requirementId)||typeof body.checked!=="boolean")return reply({error:"Invalid activity change."},409);checked=body.checked?[...new Set([...checked,body.requirementId])]:checked.filter(x=>x!==body.requirementId);}
 else if(body.action==="request"){if(status!=="in_progress"||!allowed.every(x=>checked.includes(x)))return reply({error:"Complete all activities first."},409);status="awaiting_review";}
 else if(body.action==="complete_mission"){if(status!=="in_progress"||!Array.isArray(body.checked)||body.checked.length!==allowed.length||!allowed.every(x=>body.checked.includes(x)))return reply({error:"Complete all activities first."},409);checked=allowed;status="awaiting_review";}
 else if(body.action==="toggle_batch"){if(status!=="in_progress"||!Array.isArray(body.changes)||body.changes.length>allowed.length||body.changes.some((x:unknown)=>!x||typeof x!=="object"||!("id" in x)||typeof x.id!=="string"||!allowed.includes(x.id)||!("checked" in x)||typeof x.checked!=="boolean"))return reply({error:"Invalid activity change."},409);for(const change of body.changes){checked=change.checked?[...new Set([...checked,change.id])]:checked.filter(x=>x!==change.id);}}
 else if(body.action==="approve"||body.action==="return"){if(!parent(req,user.id))return reply({error:"Unlock parent access first."},403);if(status!=="awaiting_review")return reply({error:"Badge is not awaiting review."},409);if(body.action==="approve"&&!allowed.every(x=>checked.includes(x)))return reply({error:"Incomplete activities."},409);status=body.action==="approve"?"earned":"in_progress";if(status==="earned")earned_at=new Date().toISOString();}
 else return reply({error:"Unknown action."},400);
 const row={badge_id:badge.id,content_version:badge.content_version,checked,status,earned_at,updated_at:new Date().toISOString()};
 const result=old?await table.update(row).eq("badge_id",badge.id).eq("updated_at",old.updated_at).select().maybeSingle():await table.insert(row).select().single();
 if(result.error||!result.data)return reply({error:"Progress changed or could not be saved. Reload and try again."},409);
 return reply({progress:result.data});
 }catch{return reply({error:"Quest is unavailable."},503);}}
