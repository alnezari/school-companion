export const categories = {
  fresh: ["Fresh & Dress", "الاستعداد"],
  prayer: ["Prayer", "الصلاة"],
  food: ["Food", "الطعام"],
  study: ["Study", "المذاكرة"],
  reading: ["Reading", "القراءة"],
  music: ["Music", "الموسيقى"],
  art: ["Art", "الفن"],
  sports: ["Sports", "الرياضة"],
  exercise: ["Exercise", "التمارين"],
  school: ["School", "المدرسة"],
  sleep: ["Bedtime", "النوم"],
  free: ["Free time", "وقت الراحة"],
  explore: ["Explore", "الاستكشاف"],
} as const;
export type Kind = keyof typeof categories;
export type Item = {
  id: string;
  at: string;
  en: string;
  ar: string;
  kind: Kind;
  enabled: boolean;
  requiresCompletion?: boolean;
};
export type Schedule = {
  items: Item[];
  day: string;
  done: string[];
  revision: number;
};
export const byTime = (a: Item, b: Item) => a.at.localeCompare(b.at);
export function valid(items: Item[]) {
  const times = new Set<string>(),
    ids = new Set<string>();
  for (const x of items) {
    if (
      !x ||
      !Object.hasOwn(categories, x.kind) ||
      typeof x.id !== "string" ||
      !x.id ||
      ids.has(x.id) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(x.at) ||
      typeof x.enabled !== "boolean" ||
      (x.requiresCompletion !== undefined &&
        typeof x.requiresCompletion !== "boolean") ||
      typeof x.en !== "string" ||
      typeof x.ar !== "string" ||
      !(x.en.trim() || x.ar.trim()) ||
      (x.enabled && times.has(x.at))
    )
      return false;
    if (x.enabled) times.add(x.at);
    ids.add(x.id);
  }
  return true;
}
export const digits = (value: string, ar: boolean) =>
  ar ? value.replace(/\d/g, (n) => "٠١٢٣٤٥٦٧٨٩"[+n]) : value;
export function displayTime(at: string, ar: boolean, period = false) {
  const hour = Number(at.slice(0, 2));
  return (
    digits((hour % 12 || 12) + at.slice(2), ar) +
    (period ? (hour >= 12 ? (ar ? " م" : " PM") : ar ? " ص" : " AM") : "")
  );
}
export function skyAt(time: string) {
  return time < "05:00"
    ? "night"
    : time < "12:00"
      ? "morning"
      : time < "17:00"
        ? "afternoon"
        : time < "18:30"
          ? "sunset"
          : "evening";
}
// Reordering two activities trades their slots, never their identities or checks.
export function swap(items: Item[], index: number, delta: number) {
  const target = index + delta;
  if (!items[index] || !items[target]) return items;
  return items.map((x, i) =>
    i === index
      ? { ...items[target], at: x.at }
      : i === target
        ? { ...items[index], at: x.at }
        : x,
  );
}
// Older schedules omit the flag. Keep their original category defaults.
export const track = (item: Item) =>
  item.requiresCompletion ?? (item.kind !== "free" && item.kind !== "sleep");
export function moment(items: Item[], done: string[], at: string) {
  const active = items.filter((x) => x.enabled).sort(byTime);
  const slot = active.filter((x) => x.at <= at).at(-1);
  const current =
    slot && (!track(slot) || !done.includes(slot.id)) ? slot : undefined;
  const earlier = active.filter((x) => x.at <= at && x !== current);
  const future = active.filter((x) => x.at > at);
  const overnight = !slot && active.at(-1)?.kind === "sleep";
  const kind = current?.kind ?? (overnight ? "sleep" : "free");
  // If an early finish flows into a scheduled break, show one continuous break.
  const first =
    kind === "free" && !(current && track(current))
      ? future.findIndex((x) => x.kind !== "free" || track(x))
      : 0;
  const later = first < 0 ? [] : future.slice(first);
  return {
    current,
    earlier,
    later,
    future,
    kind,
    next:
      later[0] ??
      active.find((x) => kind !== "free" || x.kind !== "free" || track(x)),
  };
}
export const mascot = (kind: Kind) =>
  kind === "free" ? "/paper/pilot.webp" : "/routine/" + kind + ".webp";
