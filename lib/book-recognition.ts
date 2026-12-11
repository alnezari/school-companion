export type Match={title:string;authors:string[];subjects:string[];isbn?:string;pages?:number;coverId?:number;googleId?:string;readingLevel?:string;category?:string;language?:string;wordCount?:number;enjoyment?:number;difficulty?:string;frontPhoto?:boolean};
export async function lookupBook(title:string,isbn:string):Promise<Match|null>{
 if(!title.trim()&&!isbn)return null;
 try{const r=await fetch("/api/books/recognize",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title,isbn}),signal:AbortSignal.timeout(12000)});if(!r.ok)return null;return (await r.json()).match||null;}catch{return null;}
}
export function validISBN(s:string){return /^97[89]\d{10}$/.test(s)&&[...s].reduce((n,c,i)=>n+Number(c)*(i%2?3:1),0)%10===0;}
export async function scanPhoto(photo:Blob):Promise<{isbn:string;title:string}>{
 const url=URL.createObjectURL(photo);
 try{
 const im=new Image();im.src=url;await im.decode();
 const {BrowserMultiFormatReader}=await import("@zxing/browser");
 const reader=new BrowserMultiFormatReader();
 const decode=async(canvas:HTMLCanvasElement)=>{try{const result=reader.decodeFromCanvas(canvas);const code=result.getText().replace(/[^0-9]/g,"");return validISBN(code)?code:"";}catch{return "";}};
 // Try a native detector when available, but retain the same portable decoder on iPad.
 const Native=(window as unknown as {BarcodeDetector?:new(options:{formats:string[]})=>{detect(source:HTMLCanvasElement):Promise<{rawValue:string}[]>}}).BarcodeDetector;
 const canvas=document.createElement("canvas");
 const attempts=[[0,0,1,1,0],[0,.25,1,.5,0],[.2,.2,.6,.6,0],[0,0,1,1,90],[.25,0,.5,1,90],[0,0,1,1,270],[0,0,1,1,180]];
 for(const [x,y,cw,ch,angle] of attempts){
 const sw=im.naturalWidth*cw,sh=im.naturalHeight*ch,scale=Math.min(1,1800/Math.max(sw,sh));
 const w=Math.max(1,Math.round(sw*scale)),h=Math.max(1,Math.round(sh*scale));
 canvas.width=angle%180?h:w;canvas.height=angle%180?w:h;
 const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)continue;
 ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(angle*Math.PI/180);
 ctx.drawImage(im,im.naturalWidth*x,im.naturalHeight*y,sw,sh,-w/2,-h/2,w,h);
 if(Native){try{const hits=await new Native({formats:["ean_13"]}).detect(canvas);const hit=hits.find(v=>validISBN(v.rawValue));if(hit)return {isbn:hit.rawValue,title:""};}catch{}}
 const isbn=await decode(canvas);if(isbn)return {isbn,title:""};
 await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
 }
 return {isbn:"",title:""};
 }catch{return {isbn:"",title:""};}finally{URL.revokeObjectURL(url);}
}
export function coverUrls(isbn?:string|null,m?:Match|null){return [...(m?.coverId?["https://covers.openlibrary.org/b/id/"+m.coverId+"-L.jpg?default=false"]:[]),...(isbn?["https://covers.openlibrary.org/b/isbn/"+encodeURIComponent(isbn)+"-L.jpg?default=false"]:[]),...(m?.googleId?["https://books.google.com/books/content?id="+encodeURIComponent(m.googleId)+"&printsec=frontcover&img=1&zoom=1"]:[])];}
export const categories=["Children's fiction","Children's nonfiction","Comics & graphic novels","Fiction","Nonfiction","Poetry","Other"];
export function categoryFor(s:string[]){const t=s.join(" ").toLowerCase();if(/graphic novel|comic|manga/.test(t))return categories[2];if(/poetry|juvenile verse/.test(t))return categories[5];if(/juvenile nonfiction|children.s nonfiction/.test(t))return categories[1];if(/juvenile fiction|children.s fiction|picture book|children.s stor/.test(t))return categories[0];if(/nonfiction|non-fiction/.test(t))return categories[4];if(/fiction/.test(t))return categories[3];return "";}
