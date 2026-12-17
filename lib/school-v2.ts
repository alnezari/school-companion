import { addDays, weekday } from "./schedule";

export type SchoolItem = {
  id: string;
  title: string;
  meta: string;
  summary: string;
  notes: string;
  week_start: string;
  subject: string;
  kind: string;
  due_date: string | null;
  assessment_date: string | null;
  review_required: boolean;
  platform: string | null;
  pages?: string | null;
  assigned_date?: string | null;
  work_dates?: string[] | null;
};
export type SchoolPlan = {
  week_start: string;
  week_number: number;
  source_url: string;
  comments: string[];
};
export const CORE_SUBJECTS = [
  "Mathematics",
  "English",
  "Arabic",
  "Science",
  "AI",
  "Islamic Studies",
] as const;
export const isCoreSubject = (name: string) =>
  (CORE_SUBJECTS as readonly string[]).includes(name);
// Existing session completion keys are numeric. Keep their historical identities
// independent of the new dashboard order, so existing completion data survives.
export const SESSION_SUBJECTS = [
  "Mathematics",
  "English",
  "Science",
  "AI",
  "Arabic",
  "Islamic Studies",
  "ANOOS",
  "Art",
  "PE",
  "HERO",
];
export const sessionKeyFor = (start: string, name: string) =>
  start + ":" + SESSION_SUBJECTS.indexOf(name);
export const keyFor = (section: string, id: string) => section + ":" + id;

const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  }).format(new Date(iso + "T12:00:00Z"));
export function weekLabel(start: string, number?: number) {
  const end = addDays(start, 4);
  const range =
    start.slice(0, 7) === end.slice(0, 7)
      ? Number(start.slice(8)) + "–" + shortDate(end)
      : shortDate(start) + "–" + shortDate(end);
  return (number == null ? "" : `Week ${number} · `) + range;
}
export function schoolWeekNumber(start: string, plans: SchoolPlan[]) {
  // Prefer the official number; never invent one when the plan is missing.
  return plans.find((p) => p.week_start === start)?.week_number;
}
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_PATTERN =
  /\b(Sun(?:day)?|Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?)\b/gi;
function dayIndex(value: string) {
  return DAYS.findIndex(
    (d) => d.toLowerCase() === value.slice(0, 3).toLowerCase(),
  );
}
function daysFromMeta(meta: string): number[] {
  const part = meta.split("·")[0].trim();
  if (!/^(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat)\b/i.test(part)) return [];
  const matches = [...part.matchAll(DAY_PATTERN)];
  const days = new Set<number>();
  for (let n = 0; n < matches.length; n++) {
    const m = matches[n],
      d = dayIndex(m[0]);
    if (d < 0) continue;
    days.add(d);
    const next = matches[n + 1];
    if (
      next &&
      /^\s*[-–—]\s*$/.test(part.slice((m.index ?? 0) + m[0].length, next.index))
    ) {
      const end = dayIndex(next[0]);
      for (let i = d; i <= end; i++) days.add(i);
    }
  }
  return [...days].sort((a, b) => a - b);
}
export function itemDays(item: SchoolItem): number[] {
  const structured = (item.work_dates ?? [])
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .map(weekday);
  return structured.length
    ? [...new Set(structured)].sort((a, b) => a - b)
    : daysFromMeta(item.meta);
}
export function dayLabel(days: number[]) {
  const groups: string[] = [];
  for (let i = 0; i < days.length; i++) {
    const first = days[i];
    let last = first;
    while (i + 1 < days.length && days[i + 1] === last + 1) {
      last = days[++i];
    }
    groups.push(first === last ? DAYS[first] : `${DAYS[first]}–${DAYS[last]}`);
  }
  return groups.join(", ");
}
export function sortLessons(items: SchoolItem[]) {
  return [...items].sort(
    (a, b) =>
      (itemDays(a)[0] ?? 7) - (itemDays(b)[0] ?? 7) ||
      a.title.localeCompare(b.title),
  );
}
const within = (date: string, start: string) =>
  date >= start && date <= addDays(start, 6);
export function homeworkFor(items: SchoolItem[], start: string) {
  // A dated assignment belongs only to its deadline week, regardless of
  // which plan introduced it. Undated assignments belong to their plan week.
  return items
    .filter(
      (i) =>
        i.kind === "homework" &&
        (i.due_date ? within(i.due_date, start) : i.week_start === start),
    )
    .sort(
      (a, b) =>
        (
          a.due_date ??
          a.work_dates?.[0] ??
          a.assigned_date ??
          addDays(a.week_start, itemDays(a)[0] ?? 6)
        ).localeCompare(
          b.due_date ??
            b.work_dates?.[0] ??
            b.assigned_date ??
            addDays(b.week_start, itemDays(b)[0] ?? 6),
        ) || a.id.localeCompare(b.id),
    );
}
export function assessmentsFor(items: SchoolItem[], start: string) {
  return items
    .filter(
      (i) =>
        i.kind === "assessment" &&
        (i.assessment_date
          ? within(i.assessment_date, start)
          : i.week_start === start),
    )
    .sort(
      (a, b) =>
        (a.assessment_date ?? a.week_start).localeCompare(
          b.assessment_date ?? b.week_start,
        ) || a.id.localeCompare(b.id),
    );
}
export function subjectWork(items: SchoolItem[], name: string, start: string) {
  const own = items.filter((i) => i.subject === name);
  return {
    review: sortLessons(
      own.filter(
        (i) => i.kind === "lesson" && i.week_start === addDays(start, -7),
      ),
    ),
    prepare: sortLessons(
      own.filter((i) => i.kind === "lesson" && i.week_start === start),
    ),
    homework: homeworkFor(own, start),
    assessment: assessmentsFor(own, start),
  };
}
export function taskKeys(
  items: SchoolItem[],
  name: string,
  start: string,
  includeReview = true,
) {
  const work = subjectWork(items, name, start);
  return Object.entries(work).flatMap(([kind, rows]) =>
    (kind === "review" && (!includeReview || !isCoreSubject(name))) ||
    (kind === "prepare" && !isCoreSubject(name))
      ? []
      : rows.map((row) => keyFor(kind, row.id)),
  );
}

export type DetailTag = {
  text: string;
  kind: "day" | "lesson" | "paper" | "platform" | "date" | "other";
  href?: string;
};
const PLATFORMS = [
  { match: /\bIXL\b/i, label: "IXL", href: "https://www.ixl.com/signin" },
  {
    match: /\bClassera\b/i,
    label: "Classera",
    href: "https://me.classera.com/student",
  },
  {
    match: /[اأإ]قر[اأ]\s+بالعربي(?:ة|ه)?|I Read Arabic/i,
    label: "أقرأ بالعربية",
    href: "https://www.ireadarabic.com/ar/Login",
  },
];
const PAGE_PREFIX =
  /(?:\b(?:pages?|p\s*\.?\s*g\.?|pp?\.?)(?=\s*[:.]?\s*\d)|(?:ال)?صفح(?:ة|ات))\s*[:.]?\s*/gi;
const normalizePage = (s: string) =>
  s
    .replace(PAGE_PREFIX, "")
    .replace(/\s*[-–—]\s*/g, "–")
    .replace(/\s*(?:,|\band\b)\s*/gi, ", ")
    .trim()
    .replace(/^[:.\s]+|[:.\s]+$/g, "");
function paperTag(part: string): string | null {
  const book = part.match(
    /^(Textbook|Student book|Workbook|Booklet|Book)\s*:?\s*(.*)$/i,
  );
  const value = book ? book[2] : part;
  if (
    !/^(?:(?:pages?|p\s*\.?\s*g\.?|pp?\.?|(?:ال)?صفح(?:ة|ات))\s*[:.]?\s*)?\d/i.test(
      value,
    ) ||
    (!book && /^\d/.test(value))
  )
    return null;
  const name = book
    ? ({
        textbook: "Textbook",
        "student book": "Textbook",
        workbook: "Workbook",
        booklet: "Booklet",
        book: "Book",
      }[book[1].toLowerCase()] ?? book[1])
    : "";
  return (name ? name + " " : "") + "p. " + normalizePage(value);
}
export function itemPresentation(item: SchoolItem): {
  title: string;
  tags: DetailTag[];
} {
  let title = item.title
    .replace(/\\n/g, " · ")
    .trim()
    .replace(/[:：]\s*$/, "");
  const tags: DetailTag[] = [];
  const add = (text: string, kind: DetailTag["kind"], href?: string) => {
    if (text && !tags.some((t) => t.text === text))
      tags.push({ text, kind, ...(href ? { href } : {}) });
  };
  if (item.kind === "lesson") {
    // Only remove unambiguous lesson references, preserving descriptive titles.
    const arabicLesson = title.match(
      /^((?:ال)?درس\s+(?:الأول|الثاني|الثالث|الرابع|الخامس|السادس|السابع|الثامن|التاسع|العاشر|[٠-٩\d]+))\s*[:：]\s*/,
    );
    if (arabicLesson) {
      add(arabicLesson[1], "lesson");
      title = title.slice(arabicLesson[0].length);
    }
    const matches = [
      ...title.matchAll(
        /(?:^|\s*·\s*)(?:Lesson\s*#?\s*)?(\d+(?:[-–]\d+)?)\s*[:–—]\s*/gi,
      ),
    ];
    for (const m of matches) add("Lesson " + m[1].replace(/–/g, "-"), "lesson");
    title = title
      .replace(
        /(?:^|\s*·\s*)(?:Lesson\s*#?\s*)?(\d+(?:[-–]\d+)?)\s*[:–—]\s*/gi,
        (m) => (m.startsWith(" ") || m.startsWith("·") ? " · " : ""),
      )
      .replace(/\s*·\s*Core Concept\s+\d+\s*[:+–—-]\s*/gi, " · ")
      .trim();
    // Nested science labels are redundant; preserve the actual activity title.
    if (title.includes(" · ") && matches.length > 1)
      title = title
        .split(" · ")
        .at(-1)!
        .replace(/^Core Concept\s+\d+\s*[:+–—-]\s*/i, "")
        .trim();
  }
  const lessonTags = tags.splice(0);
  const days = itemDays(item);
  if (days.length) add(dayLabel(days), "day");
  else if (/Throughout the week/i.test(item.meta)) add("All week", "day");
  for (const tag of lessonTags) add(tag.text, tag.kind);
  const segments = item.meta
    .split("·")
    .map((x) => x.trim())
    .filter(Boolean);
  for (const segment of segments) {
    if (
      daysFromMeta(segment).length ||
      /Throughout the week|No deadline specified/i.test(segment)
    )
      continue;
    const lesson = segment.match(/^Lesson\s*#?\s*([\d–-]+)$/i);
    if (lesson) {
      add("Lesson " + lesson[1].replace(/–/g, "-"), "lesson");
      continue;
    }
    const page = paperTag(segment);
    if (page) {
      add(page, "paper");
      continue;
    }
    if (
      PLATFORMS.some((p) => p.match.test(segment)) ||
      /^(Assigned|Due)\b/i.test(segment) ||
      /^\d{1,2}\s+[A-Za-z]{3,}$/.test(segment)
    )
      continue;
    add(segment, "other");
  }
  // Prefer structured fields if legacy metadata doesn't already include pages.
  for (const segment of (item.pages ?? "")
    .split(/\\n|\n|·/)
    .map((s) => s.trim())) {
    const page = paperTag(segment);
    if (page) add(page, "paper");
  }
  if (item.kind === "homework") {
    if (item.due_date) add("Due " + shortDate(item.due_date), "date");
    if (!item.due_date && item.assigned_date)
      add("Assigned " + shortDate(item.assigned_date), "date");
    if (!item.due_date && !days.length && !item.assigned_date)
      add("No due date", "other");
  }
  if (item.kind === "assessment" && item.assessment_date)
    add(shortDate(item.assessment_date), "date");
  // Platform links belong to homework only. Never infer a lesson platform
  // from teacher notes (which can contain adjacent independent practice).
  if (item.kind === "homework") {
    const platformText = [item.platform, item.title, item.meta]
      .filter(Boolean)
      .join(" ");
    for (const p of PLATFORMS)
      if (p.match.test(platformText)) add(p.label, "platform", p.href);
    if (item.platform && !PLATFORMS.some((p) => p.match.test(item.platform!)))
      add(item.platform, "other");
    if (/\bbooklet\b/i.test(title)) add("Booklet", "paper");
    else if (/\bpaper\b/i.test(title)) add("Paper", "paper");
    else if (/\bworksheet\b/i.test(title)) add("Worksheet", "paper");
    else if (/\bworkbook\b/i.test(title)) add("Workbook", "paper");
    else if (/\b(?:textbook|student book)\b/i.test(title))
      add("Textbook", "paper");
  }
  return { title: title || item.title, tags };
}
