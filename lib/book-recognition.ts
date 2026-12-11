export type Match={title:string;authors:string[];subjects:string[];isbn?:string;pages?:number};
export async function lookupBook(title:string,isbn:string):Promise<Match|null>{
 if(!title.trim()&&!isbn)return null;
 try{const r=await fetch("/api/books/recognize",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title,isbn}),signal:AbortSignal.timeout(12000)});if(!r.ok)return null;return (await r.json()).match||null;}catch{return null;}
}
function validISBN(s:string){return /^97[89]\d{10}$/.test(s)&&[...s].reduce((n,c,i)=>n+Number(c)*(i%2?3:1),0)%10===0;}
export async function scanPhoto(photo:Blob):Promise<{isbn:string;title:string}>{
 const url=URL.createObjectURL(photo);
 try{const {BrowserMultiFormatReader}=await import("@zxing/browser");const result=await new BrowserMultiFormatReader().decodeFromImageUrl(url);const code=result.getText().replace(/[^0-9]/g,"");return {isbn:validISBN(code)?code:"",title:""};}catch{return {isbn:"",title:""};}finally{URL.revokeObjectURL(url);}
}
export function coverUrl(isbn?:string|null){return isbn?"https://covers.openlibrary.org/b/isbn/"+encodeURIComponent(isbn)+"-L.jpg?default=false":"";}
