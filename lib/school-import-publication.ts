// Conservative publication preflight for the existing single-class UI.
// No database access or writes. A successful result is NOT authorization to publish.
import { PreviewInput, previewSchoolImport, type AuthorizedProfile } from "./school-import-preview";
import { SUBJECTS, type SubjectKey } from "./subjects";
export function publicationPreflight(input:unknown, profile:AuthorizedProfile, existingWeek:boolean){
 const preview=previewSchoolImport(input,profile);
 if(preview.status==="rejected")return {status:"blocked" as const, reasons:preview.issues};
 const p=PreviewInput.parse(input), reasons:string[]=[];
 if(existingWeek)reasons.push("Existing week: revisions require separate progress-safe workflow");
 if(p.coverage.schedule!=="complete"||p.coverage.learning!=="complete")reasons.push("Incomplete schedule or learning");
 if(!p.schedule.length||!p.learning.length)reasons.push("No schedule or learning");
 if(p.issues.length)reasons.push("Document issues require review");
 const first=Date.parse(p.window.start+"T00:00:00Z"), last=Date.parse(p.window.end+"T00:00:00Z");
 if(new Date(first).getUTCDay()!==0||last-first!==4*86400000)reasons.push("Window not supported by legacy Sunday–Thursday UI");
 const mapped=new Map<string,SubjectKey>();
 for(const s of p.schedule){
  if(s.sequence===null||s.sequence>8||s.start_time===null||s.end_time===null)reasons.push("Unsupported legacy period "+s.id);
  if(!Object.prototype.hasOwnProperty.call(SUBJECTS,s.subject)||s.subject==="other")reasons.push("Unmapped subject "+s.subject);
  else mapped.set(s.id,s.subject as SubjectKey);
 }
 for(const l of p.learning){
  if(l.period_id===null)reasons.push("Unplaced learning "+l.id);
  else if(mapped.get(l.period_id)!==l.subject)reasons.push("Unverified subject relationship "+l.id);
 }
 if(reasons.length)return {status:"blocked" as const,reasons};
 return {status:"candidate" as const,reasons:["Requires independent document verification, source storage and atomic database insert; no publication performed"]};
}
