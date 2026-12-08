import type { PlanOutput } from "./parse-schema";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const datedQuiz = /\b(?:quiz|test|assessment)\b[^\n.]{0,30}?(\d{1,2})(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s*,?\s+(\d{4})\b/gi;
const normalize = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

export function reconcileQuizDates(plan: PlanOutput): PlanOutput["dates_mentioned"] {
  const dates = [...plan.dates_mentioned];
  for (const item of plan.items) {
    for (const match of item.raw_text.matchAll(datedQuiz)) {
      const [, day, month, year] = match;
      const monthNumber = MONTHS.findIndex((name) => name.toLowerCase() === month.toLowerCase()) + 1;
      const date = `${year}-${String(monthNumber).padStart(2, "0")}-${day.padStart(2, "0")}`;
      const timestamp = Date.parse(date);
      if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== date) continue;

      const text = normalize(match[0]);
      const present = dates.some((entry) => entry.kind === "exam" && entry.date === date && (
        normalize(entry.text).includes(text) || normalize(entry.text).startsWith(item.plan_subject + " ")
      ));
      if (!present) dates.push({ text: match[0], date, kind: "exam" });
    }
  }
  return dates;
}
