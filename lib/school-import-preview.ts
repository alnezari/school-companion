// School Import Contract V1. Pure preview; never publishes or writes.
import { z } from "zod";
const id=z.string().min(1);
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>{const d=new Date(s+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;},"Invalid calendar date");
const time=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const str=z.string().nullable();
const evidence=z.object({source_id:id,locator:id,quote:str}).strict();
const refs=z.array(evidence).min(1);
const coverage=z.enum(["unknown","partial","complete"]);
export const PreviewInput=z.object({
 contract_version:z.literal("1.0"),profile_id:id,config_revision:id,
 window:z.object({start:date,end:date,term_label:str,week_label:str,timezone:id}).strict(),
 processor:z.object({provider:id,model:str}).strict(),
 sources:z.array(z.object({id,kind:z.enum(["plan","timetable","combined","calendar","other"]),uri:id,revision:id,sha256:z.string().regex(/^[a-fA-F0-9]{64}$/).nullable()}).strict()).min(1),
 coverage:z.object({schedule:coverage,learning:coverage,calendar:coverage}).strict(),
 schedule:z.array(z.object({id,date,sequence:z.number().int().positive().nullable(),start_time:time.nullable(),end_time:time.nullable(),subject:id,teacher:str,evidence:refs}).strict()),
 learning:z.array(z.object({id,date:date.nullable(),period_id:id.nullable(),subject:id,title:str,raw_text:id,pages:str,objectives:str,homework:str,activity:str,due_date:date.nullable(),evidence:refs}).strict()),
 calendar:z.array(z.object({date,kind:z.enum(["school_day","holiday","event"]),label:id,evidence:refs}).strict()),
 issues:z.array(z.object({code:id,message:id,severity:z.enum(["warning","blocking"]),affected_ids:z.array(id),evidence:z.array(evidence)}).strict())
}).strict();
export type SchoolImportV1=z.infer<typeof PreviewInput>;
export interface AuthorizedProfile {id:string;revision:string;timezone:string}
export function previewSchoolImport(input:unknown,profile:AuthorizedProfile){
 const parsed=PreviewInput.safeParse(input);
 if(!parsed.success)return {status:"rejected" as const,issues:parsed.error.issues.map(i=>i.path.join(".")+": "+i.message)};
 const p=parsed.data,errors:string[]=[],warnings:string[]=[];
 if(p.profile_id!==profile.id)errors.push("Wrong profile");
 if(p.config_revision!==profile.revision)errors.push("Stale configuration");
 if(p.window.timezone!==profile.timezone)errors.push("Wrong timezone");
 try{new Intl.DateTimeFormat("en",{timeZone:p.window.timezone});}catch{errors.push("Invalid timezone");}
 if(p.window.start>p.window.end)errors.push("Invalid window");
 const sources=new Set(p.sources.map(s=>s.id)),periods=new Map(p.schedule.map(x=>[x.id,x])),itemIds=new Set([...p.schedule,...p.learning].map(x=>x.id));
 if(sources.size!==p.sources.length||itemIds.size!==p.schedule.length+p.learning.length)errors.push("Duplicate IDs");
 const slots=new Set<string>();
 for(const x of p.schedule){
 if(x.sequence!==null){const k=x.date+":"+x.sequence;if(slots.has(k))errors.push("Duplicate slot "+k);slots.add(k);}
 if((x.start_time===null)!==(x.end_time===null)||(x.start_time!==null&&x.end_time!==null&&x.start_time>=x.end_time))errors.push("Invalid period time "+x.id);
 }
 for(const x of [...p.schedule,...p.learning,...p.calendar]){
 if(x.date!==null&&(x.date<p.window.start||x.date>p.window.end))errors.push("Outside window "+x.date);
 if(x.evidence.some(e=>!sources.has(e.source_id)))errors.push("Unknown source reference");
 }
 for(const l of p.learning){if(l.period_id!==null){const t=periods.get(l.period_id);if(!t||l.date!==t.date)errors.push("Invalid period reference "+l.id);else if(t.subject!==l.subject)warnings.push("Subject mapping requires review "+l.id);}}
 for(const x of p.issues){if(x.evidence.some(e=>!sources.has(e.source_id)))errors.push("Unknown issue source");if(x.affected_ids.some(i=>!itemIds.has(i)))errors.push("Unknown affected ID");}
 for(const [kind,items] of [["schedule",p.schedule],["learning",p.learning],["calendar",p.calendar]] as const){if(p.coverage[kind]==="unknown"&&items.length)errors.push("Unknown coverage with supplied "+kind);}
 const holidays=new Set(p.calendar.filter(x=>x.kind==="holiday").map(x=>x.date));
 if(p.schedule.some(x=>holidays.has(x.date))||p.calendar.some(x=>x.kind==="school_day"&&holidays.has(x.date)))errors.push("Conflicting school day and holiday");
 if(errors.length)return {status:"rejected" as const,issues:errors};
 return {status:"needs_review" as const,issues:[...p.issues.map(x=>x.severity+": "+x.message),...warnings,"Preview only: verify source revisions, identity, coverage and legacy mapping before publication"],counts:{sources:p.sources.length,periods:p.schedule.length,lessons:p.learning.length}};
}
