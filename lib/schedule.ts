// Dates and the school week, always in Saudi time.
export const TZ = "Asia/Riyadh";

export function todayISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
export function addDays(iso: string, n: number): string {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** 0 = Sunday … 6 = Saturday, for an ISO date. */
export function weekday(iso: string): number {
  return new Date(iso + "T12:00:00Z").getUTCDay();
}
