"use client";
import {useState,useEffect} from "react";
import Link from "next/link";
const places=[
 {name:"إثراء",query:"King Abdulaziz Center for World Culture Dhahran",wiki:"Ithra building",site:"https://www.ithra.com/"},
 {name:"أكاديمية إيجل",query:"Eagle Academy Al Khobar Saudi Arabia",wiki:"Eagle Academy Al Khobar",site:"https://theeagles.academy/ar/"},
 {name:"مركز القصيبي الرياضي",query:"Algosaibi Sport Center Al Khobar Saudi Arabia",wiki:"Algosaibi Sport Center Al Khobar",site:"https://algosaibisports.com/"}
];
type Photo={title:string;url:string;source:string;credit:string;license:string};
type PlaceResult={displayName?:string;formattedAddress?:string;googleMapsURI?:string;websiteURI?:string;nationalPhoneNumber?:string};
const maps=(q:string)=>"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(q);
const images=(q:string)=>"https://www.google.com/search?tbm=isch&q="+encodeURIComponent(q);
const directions=(q:string)=>"https://www.google.com/maps/dir/?api=1&travelmode=driving&destination="+encodeURIComponent(q);
const linkClass="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-bold text-teal-800";
function clean(s:string){return new DOMParser().parseFromString(s,"text/html").body.textContent||""}
function PhotoGallery({query}:{query:string}){
 const [photos,setPhotos]=useState<Photo[]>([]),[status,setStatus]=useState("جارٍ البحث عن الصور…");
 useEffect(()=>{const ctrl=new AbortController();setPhotos([]);setStatus("جارٍ البحث عن الصور…");
 const params=new URLSearchParams({action:"query",generator:"search",gsrsearch:query,gsrnamespace:"6",gsrlimit:"8",prop:"imageinfo",iiprop:"url|extmetadata",iiurlwidth:"640",format:"json",origin:"*"});
 fetch("https://commons.wikimedia.org/w/api.php?"+params,{signal:ctrl.signal,cache:"no-store"}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{
 const result:Photo[]=Object.values(d.query?.pages||{}).flatMap((p:any)=>{const i=p.imageinfo?.[0],m=i?.extmetadata;if(!i?.thumburl||!m?.LicenseShortName?.value||!/^https:\/\/upload\.wikimedia\.org\//.test(i.thumburl))return [];return [{title:p.title.replace(/^File:/,""),url:i.thumburl,source:i.descriptionurl,credit:clean(m.Artist?.value||"غير محدد"),license:clean(m.LicenseShortName.value)}]});
 setPhotos(result);setStatus(result.length?"":"لا توجد صور مطابقة في هذا المصدر. استخدم بحث الصور أو الخرائط.");
 }).catch(()=>{if(!ctrl.signal.aborted)setStatus("تعذر تحميل الصور من المصدر.")});return()=>ctrl.abort();
 },[query]);
 return <div>{status&&<p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{status}</p>}<div className="grid grid-cols-2 gap-2">{photos.map(p=><a key={p.url} href={p.source} target="_blank" rel="noreferrer" className="overflow-hidden rounded-xl border bg-white"><img src={p.url} alt={p.title} className="h-32 w-full object-cover" loading="lazy"/><div className="p-2 text-[10px] text-slate-600 break-words">{p.title}<br/>{p.credit} · {p.license}</div></a>)}</div></div>
}
export default function ExplorerLab(){
 const [index,setIndex]=useState(0),[mode,setMode]=useState("gallery"),[demo,setDemo]=useState(""),[result,setResult]=useState<PlaceResult[]>([]),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 const p=places[index];
 async function tryPlaces(){if(!demo.trim()||busy)return;setBusy(true);setResult([]);setNotice("");try{
 const r=await fetch("https://places.googleapis.com/v1/places:searchText",{method:"POST",headers:{"Content-Type":"application/json","X-Goog-Api-Key":demo.trim(),"X-Goog-FieldMask":"places.displayName,places.formattedAddress,places.googleMapsUri,places.websiteUri,places.nationalPhoneNumber"},body:JSON.stringify({textQuery:p.query,languageCode:"ar",maxResultCount:3})});
 const d=await r.json();if(!r.ok)throw Error(d.error?.status||"تعذر البحث");setResult((d.places||[]).map((v:any)=>({displayName:v.displayName?.text,formattedAddress:v.formattedAddress,googleMapsURI:v.googleMapsUri,websiteURI:v.websiteUri,nationalPhoneNumber:v.nationalPhoneNumber})));setNotice(d.places?.length?"":"لم توجد نتائج.");
 }catch(e){setNotice("تعذر البحث: "+(e instanceof Error?e.message:"خطأ في الاتصال"))}finally{setBusy(false)}}
 return <main dir="rtl" className="min-h-dvh bg-kid text-ink p-4"><div className="mx-auto max-w-xl space-y-3"><header className="flex items-center justify-between"><h1 className="text-xl font-extrabold">مختبر الاستكشاف</h1><Link href="/parent/explore" className={linkClass}>رجوع</Link></header><p className="text-sm text-slate-600">ثلاث جهات، ثلاث طرق. النتائج مباشرة من المصادر ولا تُحفظ في قاعدة البيانات.</p>
 <div className="grid grid-cols-3 gap-1">{places.map((v,i)=><button key={v.name} onClick={()=>{setIndex(i);setResult([]);setNotice("")}} disabled={busy} className={"rounded-xl px-2 py-3 text-xs font-bold "+(i===index?"bg-teal-700 text-white":"bg-white")}>{v.name}</button>)}</div>
 <div className="grid grid-cols-3 gap-1">{[["gallery","صور مباشرة"],["maps","Google Maps"],["places","Google Places"]].map(([k,label])=><button key={k} disabled={busy} onClick={()=>setMode(k)} className={"rounded-lg py-2 text-xs font-bold "+(k===mode?"bg-teal-700 text-white":"bg-white")}>{label}</button>)}</div>
 <section className="rounded-2xl bg-white border p-4 space-y-3"><h2 className="text-lg font-extrabold">{p.name}</h2>
 {mode==="gallery"&&<><PhotoGallery key={p.wiki} query={p.wiki}/><p className="text-xs text-slate-600">صور مباشرة من Wikimedia؛ تحقق من تطابق الصورة مع الجهة.</p></>}
 {mode==="maps"&&<div className="space-y-2"><p className="text-sm">افتح بطاقة المكان الأصلية في خرائط Google لمشاهدة الصور والتقييمات والمسار. لا يتطلب مفتاحاً.</p><a className={linkClass+" w-full"} href={maps(p.query)} target="_blank" rel="noreferrer">فتح بطاقة المكان والصور ↗</a><a className={linkClass+" w-full"} href={directions(p.query)} target="_blank" rel="noreferrer">الاتجاهات ووقت القيادة ↗</a><p className="text-xs text-slate-500">تظهر التفاصيل في Google Maps، لا داخل البطاقة.</p></div>}
 {mode==="places"&&<div className="space-y-3"><p className="text-sm">اختبار بحث Google Places المباشر بمفتاح Maps Demo المجاني. لا يدعم صور المستخدمين. المفتاح في ذاكرة الصفحة فقط.</p><a className="text-sm underline text-teal-700" href="https://developers.google.com/maps/demo-key" target="_blank" rel="noreferrer">الحصول على مفتاح تجربة مجاني ↗</a><input type="password" autoComplete="off" value={demo} onChange={e=>setDemo(e.target.value)} placeholder="Maps Demo Key" className="w-full rounded-xl border p-3" dir="ltr"/><button disabled={!demo.trim()||busy} onClick={()=>void tryPlaces()} className="w-full rounded-xl bg-teal-700 p-3 text-white disabled:opacity-40">{busy?"جارٍ البحث…":"بحث مباشر"}</button>{notice&&<p className="text-sm">{notice}</p>}{result.map((v,i)=><div key={i} className="rounded-xl border p-3 space-y-1"><strong>{v.displayName}</strong><p className="text-sm">{v.formattedAddress}</p>{v.nationalPhoneNumber&&<p dir="ltr">{v.nationalPhoneNumber}</p>}<div className="flex gap-2 flex-wrap">{v.googleMapsURI&&<a className={linkClass} href={v.googleMapsURI} target="_blank" rel="noreferrer">Google Maps</a>}{v.websiteURI&&<a className={linkClass} href={v.websiteURI} target="_blank" rel="noreferrer">الموقع</a>}</div><p className="text-xs text-slate-500">Google Maps</p></div>)}</div>}
 <div className="grid grid-cols-2 gap-2"><a href={images(p.query)} target="_blank" rel="noreferrer" className={linkClass}>بحث الصور ↗</a><a href={p.site} target="_blank" rel="noreferrer" className={linkClass}>الموقع الرسمي ↗</a></div></section>
 </div></main>
}
