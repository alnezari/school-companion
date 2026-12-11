// Provider-independent, preview-only validation. No database writes.
import { z } from "zod";
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s => {const d=new Date(s+"T00:00:00Z");return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10)===s;}, "Invalid calendar date");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const id=z.string().min(1).max(200);
const evidence=z.object({source_id:id, locator:z.string().min(1)}).strict();
const source=z.object({id, revision:id, locator:z.string().min(1)}).strict();
const period=z.object({id,date,subject:id,slot:z.number().int().positive().optional(),start_time:time.optional(),end_time:time.optional(),evidence:z.array(evidence).min(1)}).strict();
const lesson=z.object({id,date,subject:id,period_id:id.optional(),raw_text:z.string().min(1),homework:z.string().nullable().optional(),evidence:z.array(evidence).min(1)}).strict();
export const PreviewInput=z.object({contract_version:z.literal("1.0"),profile_id:id,start_date:date,end_date:date,sources:z.array(source).min(1),periods:z.array(period).optional(),lessons:z.array(lesson),issues:z.array(z.string()).default([])}).strict();
export function previewSchoolImport(input:unknown, authorizedProfile:string) {
 const parsed=PreviewInput.safeParse(input);
 if(!parsed.success)return {status:"rejected" as const,issues:parsed.error.issues.map(i=>i.path.join(".")+": "+i.message)};
 const p=parsed.data, errors:string[]=[];
 if(p.profile_id!==authorizedProfile)errors.push("Wrong profile");
 if(p.start_date>p.end_date)errors.push("Invalid window");
 const sources=new Set(p.sources.map(s=>s.id)), periods=new Map((p.periods??[]).map(x=>[x.id,x]));
 if(sources.size!==p.sources.length||periods.size!==(p.periods??[]).length||new Set(p.lessons.map(x=>x.id)).size!==p.lessons.length)errors.push("Duplicate IDs");
 const slots=new Set<string>();
 for(const x of p.periods??[]){
 if(x.slot!==undefined){const k=x.date+":"+x.slot;if(slots.has(k))errors.push("Duplicate slot "+k);slots.add(k);}
 if((x.start_time===undefined)!==(x.end_time===undefined)||(x.start_time&&x.end_time&&x.start_time>=x.end_time))errors.push("Invalid period time "+x.id);
 }
 for(const x of [...(p.periods??[]),...p.lessons]){
 if(x.date<p.start_date||x.date>p.end_date)errors.push("Outside window "+x.id);
 if(x.evidence.some(e=>!sources.has(e.source_id)))errors.push("Unknown source "+x.id);
 }
 for(const l of p.lessons){if(l.period_id){const t=periods.get(l.period_id);if(!t||t.date!==l.date||t.subject!==l.subject)errors.push("Invalid period reference "+l.id);}}
 if(errors.length)return {status:"rejected" as const,issues:errors};
 return {status:"needs_review" as const,issues:[...p.issues,"Preview only: source revisions, scope and legacy mapping require verification"],counts:{sources:p.sources.length,periods:p.periods?.length??0,lessons:p.lessons.length}};
}
