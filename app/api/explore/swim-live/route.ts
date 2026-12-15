import {NextResponse} from "next/server";
import {supabaseServer} from "@/lib/supabase/server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const origin="50.2095469,26.3288375";
const ap="https://www.apraceswimming.com/facility/eurovillage-compound/";
const sls="https://habhab.net/activities/sls-kids-swimming-khobar";
const qad="https://alqadsiahmsa.com/ar";
const directory="https://habhab.net/cities/sa-city-khobar/providers";
type Row={name:string;source:string;phone:string|null;maps:string|null;point:string|null;photo:string|null;photoType:string|null;notice:string|null;minutes:number|null;km:number|null;error?:string};
const reply=(d:unknown,status=200)=>NextResponse.json(d,{status,headers:{"Cache-Control":"private, no-store"}});
const decode=(s:string)=>s.replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&nbsp;/g," ");
function attrs(tag:string){const a:Record<string,string>={};for(const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))a[m[1].toLowerCase()]=decode(m[2]??m[3]);return a}
function parse(html:string){return {images:Array.from(html.matchAll(/<img\b[^>]*>/gi),m=>attrs(m[0])),links:Array.from(html.matchAll(/<a\b[^>]*>/gi),m=>attrs(m[0]).href).filter(Boolean),text:decode(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g,"\n")).split("\n").map(s=>s.trim()).filter(Boolean)}}
async function fetchPublic(url:string){const r=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(10000),redirect:"follow",headers:{"User-Agent":"Taym-family-explorer/1.0 (occasional development test)"}});if(!r.ok)throw Error("HTTP "+r.status);return r}
function imageURL(src:string|undefined,base:string){if(!src)return null;try{const u=new URL(src,base);return u.protocol==="https:"?u.href:null}catch{return null}}
function mapURL(url:string|undefined){if(!url)return null;try{const u=new URL(url);return u.protocol==="https:"&&["maps.app.goo.gl","www.google.com","maps.google.com","google.com"].includes(u.hostname)?u.href:null}catch{return null}}
function empty(name:string,source:string):Row{return {name,source,phone:null,maps:null,point:null,photo:null,photoType:null,notice:null,minutes:null,km:null}}
async function branch(id:number):Promise<Row>{
 const row= id===0?empty("AP Race – يوروفيليج",ap):id===1?empty("SLS – قرطبة",sls):empty("القادسية – مدينة العمال",qad);
 try{
 const html=await (await fetchPublic(row.source)).text(), p=parse(html);
 if(id===0){row.photo=imageURL(p.images.find(a=>a.alt==="Eurovillage Compound")?.src,ap);row.photoType="صورة الفرع";row.phone=p.text.find(t=>/^\+966[\d ]{9,}$/.test(t))??null;row.maps=mapURL(p.links.find(l=>l.startsWith("https://maps.app.goo.gl/")));if(row.maps)row.point="50.1869313,26.3368643";}
 if(id===1){row.photo=imageURL(p.images.find(a=>a.alt?.startsWith("صورة من نشاط تعليم السباحة"))?.src,sls);row.photoType="صورة النشاط المنشورة";const wa=p.links.find(l=>/^https:\/\/wa\.me\/966\d{9}/.test(l));row.phone=wa?"+"+new URL(wa).pathname.replace(/\//g,""):null;if(p.text.some(t=>t.includes("85VJ+9X")))row.point="50.1824375,26.3434375";}
 if(id===2){row.phone=p.text.find(t=>/^05[\d ]{8,}$/.test(t))??null;row.notice=p.text.find(t=>t.includes("التسجيل الجديد مغلق"))??null;const start=html.indexOf('name:"أكاديمية القادسية - العقربية"');if(start>=0){const link=p.links.find(l=>l.includes("query_place_id=")&&l.includes("4253"));const pos=link?html.indexOf(link,start):-1;const m=pos>=0?html.slice(pos,pos+3000).match(/latitude:([\d.]+),longitude:([\d.]+)/):null;if(m){row.point=m[2]+","+m[1];row.maps=mapURL(link)}}}
 }catch(e){row.error=e instanceof Error?e.message:"Source unavailable"}
 return row;
}
async function discover(){const html=await (await fetchPublic(directory)).text();const found=new Map<string,{name:string;source:string}>();for(const m of html.matchAll(/<article\b[^>]*>[\s\S]*?<\/article>/gi)){const p=parse(m[0]);const href=p.links.find(l=>l.startsWith("/places/"));if(href&&p.text.some(t=>t.includes("سباحة"))){const name=p.images.find(a=>a.alt)?.alt;if(name)found.set(href,{name,source:new URL(href,directory).href})}}return Array.from(found.values())}
let last=0;
let cached:unknown=null;
let pending:Promise<unknown>|null=null;
async function run(){const [rows,discovery]=await Promise.all([Promise.all([0,1,2].map(branch)),discover().then(candidates=>({candidates,error:null})).catch(()=>({candidates:[],error:"Directory unavailable"}))]);const valid=rows.filter(r=>r.point);let routeError:string|null=null;if(valid.length){try{const coords=[origin,...valid.map(r=>r.point)].join(";");const dest=valid.map((_,i)=>i+1).join(";");const matrix=await(await fetchPublic("https://routing.openstreetmap.de/routed-car/table/v1/driving/"+coords+"?sources=0&destinations="+dest+"&annotations=distance,duration")).json();if(matrix.code!=="Ok")throw Error("Routing unavailable");valid.forEach((r,i)=>{const s=matrix.durations?.[0]?.[i],m=matrix.distances?.[0]?.[i];r.minutes=typeof s==="number"&&Number.isFinite(s)?Math.round(s/60):null;r.km=typeof m==="number"&&Number.isFinite(m)?Math.round(m/100)/10:null})}catch{routeError="تعذر حساب المسارات"}}return {rows:rows.sort((a,b)=>(a.minutes??Infinity)-(b.minutes??Infinity)),...discovery,routeError,origin:"ICON الروابي (معلم عام)",checkedAt:new Date().toISOString()}}
export async function GET(){try{const sb=await supabaseServer();const {data:{user},error}=await sb.auth.getUser();if(error||!user)return reply({error:"Unauthorized"},401);const membership=await sb.rpc("explore_family_catalog");if(membership.error)return reply({error:"Forbidden"},403);if(cached&&Date.now()-last<300000)return reply(cached);if(!pending)pending=run().then(d=>{cached=d;last=Date.now();return d}).finally(()=>{pending=null});return reply(await pending)}catch{return reply({error:"Live probe unavailable"},503)}}
