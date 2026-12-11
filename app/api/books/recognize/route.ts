import {NextResponse} from "next/server";
import {supabaseServer} from "@/lib/supabase/server";
export const runtime="nodejs";
const norm=(s:string)=>s.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
async function json(url:string){try{const r=await fetch(url,{signal:AbortSignal.timeout(5000),headers:{"User-Agent":"SchoolCompanionReading/1.0"}});return r.ok?await r.json():null;}catch{return null;}}
const pages=(n:unknown)=>typeof n==="number"&&Number.isInteger(n)&&n>0&&n<=10000?n:undefined;
export async function POST(req:Request){
 const sb=await supabaseServer();const {data:{user}}=await sb.auth.getUser();if(!user)return NextResponse.json({error:"Unauthorized"},{status:401});const {data:fam}=await sb.from("family_members").select("user_id").eq("user_id",user.id).maybeSingle();if(!fam)return NextResponse.json({error:"Forbidden"},{status:403});
 try{const body=await req.json();const title=typeof body.title==="string"?body.title.slice(0,300).trim():"";const raw=typeof body.isbn==="string"?body.isbn:"";const isbn=/^97[89]\d{10}$/.test(raw)&&[...raw].reduce((n,c,i)=>n+Number(c)*(i%2?3:1),0)%10===0?raw:"";if(!title&&!isbn)return NextResponse.json({match:null});
 const q=new URLSearchParams({fields:"title,author_name,isbn,subject,cover_i,language",limit:"8"});q.set(isbn?"isbn":"title",isbn||title);
 const [ol,edition,g]=await Promise.all([json("https://openlibrary.org/search.json?"+q),isbn?json("https://openlibrary.org/isbn/"+isbn+".json"):Promise.resolve(null),json("https://www.googleapis.com/books/v1/volumes?"+new URLSearchParams({q:isbn?"isbn:"+isbn:"intitle:"+title,maxResults:"8"}))]);
 const oh=(ol?.docs||[]).filter((d:any)=>isbn?d.isbn?.includes(isbn):norm(d.title||"")===norm(title));const d=oh.length===1?oh[0]:null;
 const gh=(g?.items||[]).filter((x:any)=>isbn?x.volumeInfo?.industryIdentifiers?.some((i:any)=>i.identifier===isbn):norm(x.volumeInfo?.title||"")===norm(title));const item=gh.length===1?gh[0]:null;const v=item?.volumeInfo;
 if(!d&&!v&&!edition?.title)return NextResponse.json({match:null});
 let authors=d?.author_name?.length?d.author_name:v?.authors||[];
 if(!authors.length&&edition?.authors?.length){const rows=await Promise.all(edition.authors.slice(0,3).map((x:any)=>typeof x.key==="string"&&/^\/authors\/OL\d+A$/.test(x.key)?json("https://openlibrary.org"+x.key+".json"):null));authors=rows.map((x:any)=>x?.name).filter(Boolean);}
 return NextResponse.json({match:{title:edition?.title||d?.title||v?.title,authors,subjects:[...new Set([...(v?.categories||[]),...(d?.subject||[])])].slice(0,5),isbn:isbn||undefined,pages:isbn?(pages(edition?.number_of_pages)||pages(v?.pageCount)):undefined,coverId:edition?.covers?.find((n:number)=>n>0)||d?.cover_i,googleId:v?.imageLinks?item.id:undefined,language:edition?.languages?.[0]?.key?.split("/").pop()||v?.language||(d?.language?.length===1?d.language[0]:undefined)}});
 }catch{return NextResponse.json({match:null},{status:400});}
}