export type Match={title:string;authors:string[];subjects:string[];isbn?:string;cover?:string;source:string;year?:number};
export async function lookupBook(title:string,isbn:string):Promise<Match|null>{
 if(!title.trim()&&!isbn)return null;
 try{const r=await fetch("/api/books/recognize",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title,isbn}),signal:AbortSignal.timeout(12000)});if(!r.ok)return null;return (await r.json()).match||null;}catch{return null;}
}
function validISBN(s:string){return /^97[89]\d{10}$/.test(s)&&[...s].reduce((n,c,i)=>n+Number(c)*(i%2?3:1),0)%10===0;}
export async function scanPhoto(photo:Blob):Promise<{isbn:string;title:string}>{
 const url=URL.createObjectURL(photo);let isbn="";
 try{
  try{const {BrowserMultiFormatReader}=await import("@zxing/browser");const reader=new BrowserMultiFormatReader();const result=await reader.decodeFromImageUrl(url);const code=result.getText().replace(/[^0-9]/g,"");if(validISBN(code))isbn=code;}catch{}
  if(isbn){const m=await lookupBook("",isbn);if(m)return {isbn,title:m.title};}
  const {createWorker}=await import("tesseract.js");const worker=await createWorker("eng");
  try{const result=await worker.recognize(url);const lines=result.data.text.split(/\n/).map(s=>s.trim()).filter(s=>s.length>2);const code=result.data.text.match(/97[89](?:[\s-]*\d){10}/g)?.map(s=>s.replace(/\D/g,"")).find(validISBN);return {isbn:isbn||code||"",title:lines.slice(0,3).join(" ").slice(0,300)};}finally{await worker.terminate();}
 }finally{URL.revokeObjectURL(url);}
}
