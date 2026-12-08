import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PlanOutput, TimetableOutput } from "@/lib/parse-schema";
import { extractTimetableGrid } from "@/lib/timetable-grid";
import { reconcileQuizDates } from "@/lib/quiz-dates";
import { placeWeek, type Period } from "@/lib/placement";
import { SUBJECTS } from "@/lib/subjects";
import { DAY_NAMES } from "@/lib/i18n";

import { MODEL, ReadError, readDocument, type ReaderDocument } from "@/lib/openai-reader";

export { ReadError };
const ALLOWED: Record<string, "pdf" | "image"> = { "application/pdf": "pdf", "image/jpeg": "image", "image/png": "image", "image/webp": "image" };
const MAX_BYTES = 20 * 1024 * 1024;
const DAY_IDX: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4 };
const HHMM = /^([01]?\d|2[0-3]):[0-5]\d$/;
type SB = SupabaseClient;
export type Issue = { en: string; ar: string };

export function checkFile(v: FormDataEntryValue | null): File | null {
  if (!(v instanceof File) || v.size === 0) return null;
  if (!ALLOWED[v.type]) throw new ReadError("bad_type", `Unsupported file type ${v.type}. Use PDF, JPG, PNG or WebP.`, [], 400);
  if (v.size > MAX_BYTES) throw new ReadError("too_big", "File is larger than 20 MB.", [], 400);
  return v;
}

/** Keeps the original in storage first, whatever happens next, and returns the document for extraction. */
export async function storeFile(sb: SB, file: File, folder: string, stem: string) {
  checkFile(file);
  const kind = ALLOWED[file.type];
  const bytes = Buffer.from(await file.arrayBuffer());
  const hash = createHash("sha256").update(bytes).digest("hex");
  const ext = file.name.split(".").pop()?.toLowerCase() || (kind === "pdf" ? "pdf" : "jpg");
  const storagePath = `${folder}/${stem}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const up = await sb.storage.from("documents").upload(storagePath, bytes, { contentType: file.type, upsert: false });
  if (up.error) throw new ReadError("storage", up.error.message, [], 500);
  const name = kind === "pdf" && !file.name.toLowerCase().endsWith(".pdf") ? file.name + ".pdf" : file.name;
  const doc: ReaderDocument = { name, mediaType: file.type, base64: bytes.toString("base64") };
  return { storagePath, doc, hash };
}

export async function readTimetable(sb: SB, doc: ReaderDocument, storagePath: string, validFrom: string, className: string | null, fileHash?: string) {
  let rules = fs.readFileSync(path.join(process.cwd(), "rules", "timetable-rules.md"), "utf8");
  if (className) rules += `\n\n# The class to read\nThis document may hold the timetables of several classes, one after another. Read ONLY the grid for class "${className}" and ignore every other class. If there is no grid for "${className}", set is_timetable to false and say in what_i_saw which classes you found.\n`;
  const grid = await extractTimetableGrid(doc, className).catch(() => null);
  const parsed = grid ?? (await readDocument(doc, rules, "timetable", TimetableOutput, 16000, 85000)).parsed;
  if (!parsed.is_timetable || parsed.periods.length === 0) throw new ReadError("not_a_timetable", parsed.what_i_saw, parsed.problems);
  if (className && parsed.class_name && parsed.class_name.replace(/\s/g, "").toUpperCase() !== className.replace(/\s/g, "").toUpperCase())
    throw new ReadError("wrong_class", `The reader returned class "${parsed.class_name}" instead of "${className}".`, parsed.problems);

  // Validate in code. Anything odd becomes an issue; nothing is silently fixed.
  const issues: Issue[] = parsed.problems.map((p) => ({ en: p, ar: p }));
  const seen = new Set<string>();
  const timesBySlot = new Map<number, string>();
  const periods: { day: number; slot: number; start_time: string; end_time: string; subject_key: string; teacher: string | null }[] = [];
  for (const p of parsed.periods) {
    const day = DAY_IDX[p.day];
    const key = `${day}-${p.slot}`;
    if (p.slot < 1 || p.slot > 8 || !HHMM.test(p.start_time) || !HHMM.test(p.end_time) || seen.has(key)) {
      issues.push({ en: `Skipped an unreadable cell: ${p.day} period ${p.slot} "${p.subject_text}" ${p.start_time}-${p.end_time}.`, ar: `تم تجاهل خلية غير مقروءة: ${p.day} حصة ${p.slot} "${p.subject_text}" ${p.start_time}-${p.end_time}.` });
      continue;
    }
    const times = [p.start_time, p.end_time].map((time) => time.padStart(5, "0")).join("–");
    const earlier = timesBySlot.get(p.slot);
    if (earlier && earlier !== times) {
      throw new ReadError("inconsistent_timetable", `Period ${p.slot} has conflicting times in the same timetable: ${earlier} and ${times}.`, parsed.problems);
    }
    timesBySlot.set(p.slot, times);
    if (p.subject_key === "other") issues.push({ en: `${p.day} period ${p.slot}: unknown subject "${p.subject_text}". Fix it by hand on the timetable page.`, ar: `${p.day} حصة ${p.slot}: مادة غير معروفة "${p.subject_text}". صحّحها يدويًا في صفحة الجدول.` });
    seen.add(key);
    periods.push({ day, slot: p.slot, start_time: p.start_time, end_time: p.end_time, subject_key: p.subject_key in SUBJECTS ? p.subject_key : "other", teacher: p.teacher });
  }
  if (periods.length < 20) issues.push({ en: `Only ${periods.length} periods were read; a full week has about 39. Check the original.`, ar: `قُرئت ${periods.length} حصة فقط؛ الأسبوع الكامل فيه نحو 39. راجع المستند الأصلي.` });

  const tt = { name: `${parsed.class_name ?? "Timetable"} from ${validFrom}`, valid_from: validFrom, source_path: storagePath, notes: parsed.what_i_saw, class_name: parsed.class_name, issues, model: grid ? "pdf-grid" : MODEL, file_hash: fileHash ?? null };
  const { data: id, error } = await sb.rpc("replace_timetable", { p_tt: tt, p_periods: periods });
  if (error) throw new ReadError("db", error.message, [], 500);
  return { timetableId: id as string, count: periods.length, issues, what_i_saw: parsed.what_i_saw };
}

function timetableText(periods: Period[]) {
  const lines = ["Day | Period | Time | Subject (key)"];
  for (const p of periods)
    lines.push(`${DAY_NAMES.en[p.day]} | ${p.slot} | ${p.start_time.slice(0, 5)}-${p.end_time.slice(0, 5)} | ${SUBJECTS[p.subject_key]?.en ?? "Other"} (${p.subject_key})`);
  return lines.join("\n");
}

/** The timetable a week should be placed on: the one read with it, else the newest one that was valid by then, else the newest at all. */
export async function timetableFor(sb: SB, weekStart: string | null): Promise<string | null> {
  const q = sb.from("timetables").select("id").order("valid_from", { ascending: false }).order("created_at", { ascending: false }).limit(1);
  const { data } = await (weekStart ? q.lte("valid_from", weekStart) : q).maybeSingle();
  if (data) return data.id as string;
  if (!weekStart) return null;
  return timetableFor(sb, null);
}

/** Reads the weekly plan against one timetable and writes the week. */
export async function readPlan(sb: SB, doc: ReaderDocument, storagePath: string, timetableId: string | null, expectedWeek?: number) {
  const tt = timetableId ? { id: timetableId } : null;
  if (!tt) throw new ReadError("no_timetable", "No timetable is stored yet. Upload the timetable together with the plan.", [], 400);
  const { data: periodsRaw } = await sb.from("periods").select("day,slot,start_time,end_time,subject_key,teacher").eq("timetable_id", tt.id).order("day").order("slot");
  const periods = (periodsRaw || []) as Period[];

  const rules = fs.readFileSync(path.join(process.cwd(), "rules", "weekly-plan-rules.md"), "utf8");
  const system = `${rules}\n\n# The current fixed timetable (Sunday to Thursday, 8 periods)\n${timetableText(periods)}\n`;
  const { parsed, usage } = await readDocument(doc, system, "weekly_plan", PlanOutput, 32000, 170000);
  if (!parsed.is_weekly_plan || parsed.items.length === 0) throw new ReadError("not_a_plan", parsed.what_i_saw, parsed.reading_problems);
  if (!parsed.start_date) throw new ReadError("no_dates", `The reader could not find the week's dates. It saw: ${parsed.what_i_saw}`, parsed.reading_problems);

  if (expectedWeek !== undefined && parsed.week_number !== expectedWeek) {
    throw new ReadError("wrong_week", `Expected Week ${expectedWeek}; the reader found ${parsed.week_number === null ? "no week number" : `Week ${parsed.week_number}`}.`);
  }

  const { entries, issues, confidence } = placeWeek(parsed, periods);
  const start = parsed.start_date;
  const end = parsed.end_date || new Date(new Date(start + "T12:00:00Z").getTime() + 4 * 86400000).toISOString().slice(0, 10);
  const week = {
    title: parsed.what_i_saw, grade: parsed.grade, term: parsed.term, week_number: parsed.week_number,
    start_date: start, end_date: end, value_of_week: parsed.value_of_week, source_path: storagePath,
    confidence, issues, dates_mentioned: reconcileQuizDates(parsed), model: MODEL, usage, timetable_id: tt.id,
  };
  const { data: weekId, error } = await sb.rpc("replace_week", { p_week: week, p_entries: entries });
  if (error) throw new ReadError("db", error.message, [], 500);
  return { weekId: weekId as string, weekNumber: parsed.week_number, start, end, confidence, issues, what_i_saw: parsed.what_i_saw, counts: { items: parsed.items.length, placed: entries.filter((e) => e.placed).length } };
}
