import {NextResponse} from "next/server";
import {supabaseServer} from "@/lib/supabase/server";
export const runtime="nodejs";
const norm=(s:string)=>s.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
export async function POST(req:Request){
 const sb=await supabaseServer();const {data:{user}}=await sb.auth.getUser();if(!user)return NextResponse.json({error:"Unauthorized"},{status:401});
 const {data:fam}=await sb.from("family_members").select("user_id").eq("user_id",user.id).maybeSingle();if(!fam)return NextResponse.json({error:"Forbidden"},{status:403});
 try{const body=await req.json();const title=typeof body.title==="string"?body.title.slice(0,300).trim():"";const raw=typeof body.isbn==="string"?body.isbn:"";const isbn=/^97[89]\d{10}$/.test(raw)&&[...raw].reduce((n,c,i)=>n+Number(c)*(i%2?3:1),0)%10===0?raw:"";if(!title&&!isbn)return NextResponse.json({match:null});
 const q=new URLSearchParams({fields:"title,author_name,cover_i,isbn,subject,first_publish_year",limit:"8"});if(isbn)q.set("isbn",isbn);else q.set("title",title);
 try{const r=await fetch("https://openlibrary.org/search.json?"+q,{signal:AbortSignal.timeout(4500),headers:{"User-Agent":"SchoolCompanionReading/1.0"}});if(r.ok){const j=await r.json();const hits=(j.docs||[]).filter((d:any)=>isbn?d.isbn?.includes(isbn):norm(d.title||"")===norm(title));if(hits.length===1){const d=hits[0];return NextResponse.json({match:{title:d.title,authors:d.author_name||[],subjects:(d.subject||[]).slice(0,8),isbn:isbn||undefined,cover:d.cover_i?"https://covers.openlibrary.org/b/id/"+d.cover_i+"-M.jpg":undefined,source:"Open Library",year:d.first_publish_year}});}}}catch{}
 try{const g=await fetch("https://www.googleapis.com/books/v1/volumes?"+new URLSearchParams({q:isbn?"isbn:"+isbn:"intitle:"+title,maxResults:"8"}),{signal:AbortSignal.timeout(4500)});if(g.ok){const j=await g.json();const hits=(j.items||[]).map((x:any)=>x.volumeInfo).filter((v:any)=>isbn?v.industryIdentifiers?.some((i:any)=>i.identifier===isbn):norm(v.title||"")===norm(title));if(hits.length===1){const v=hits[0];return NextResponse.json({match:{title:v.title,authors:v.authors||[],subjects:v.categories||[],isbn:isbn||undefined,source:"Google Books",year:Number(v.publishedDate?.slice(0,4))||undefined}});}}}catch{}
 return NextResponse.json({match:null});
 }catch{return NextResponse.json({match:null},{status:400});}
}
