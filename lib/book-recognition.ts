export type Match={title:string;authors:string[];subjects:string[];isbn?:string;pages?:number;coverId?:number;googleId?:string;readingLevel?:string;category?:string;language?:string;wordCount?:number;enjoyment?:number;difficulty?:string};
export async function lookupBook(title:string,isbn:string):Promise<Match|null>{
 if(!title.trim()&&!isbn)return null;
 try{const r=await fetch("/api/books/recognize",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title,isbn}),signal:AbortSignal.timeout(12000)});if(!r.ok)return null;return (await r.json()).match||null;}catch{return null;}
}
function validISBN(s:string){return /^97[89]\d{10}$/.test(s)&&[...s].reduce((n,c,i)=>n+Number(c)*(i%2?3:1),0)%10===0;}
export async function scanPhoto(photo:Blob):Promise<{isbn:string;title:string}>{
 const url=URL.createObjectURL(photo);
 try{const {BrowserMultiFormatReader}=await import("@zxing/browser");const result=await new BrowserMultiFormatReader().decodeFromImageUrl(url);const code=result.getText().replace(/[^0-9]/g,"");return {isbn:validISBN(code)?code:"",title:""};}catch{return {isbn:"",title:""};}finally{URL.revokeObjectURL(url);}
}
export function coverUrls(isbn?:string|null,m?:Match|null){return [...(m?.coverId?["https://covers.openlibrary.org/b/id/"+m.coverId+"-L.jpg?default=false"]:[]),...(isbn?["https://covers.openlibrary.org/b/isbn/"+encodeURIComponent(isbn)+"-L.jpg?default=false"]:[]),...(m?.googleId?["https://books.google.com/books/content?id="+encodeURIComponent(m.googleId)+"&printsec=frontcover&img=1&zoom=1"]:[])];}
export const categories=["Children's fiction","Children's nonfiction","Comics & graphic novels","Fiction","Nonfiction","Poetry","Other"];
export function categoryFor(s:string[]){const t=s.join(" ").toLowerCase();if(/graphic novel|comic|manga/.test(t))return categories[2];if(/poetry|juvenile verse/.test(t))return categories[5];if(/juvenile nonfiction|children.s nonfiction/.test(t))return categories[1];if(/juvenile fiction|children.s fiction|picture book|children.s stor/.test(t))return categories[0];if(/nonfiction|non-fiction/.test(t))return categories[4];if(/fiction/.test(t))return categories[3];return "";}
