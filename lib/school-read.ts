import { todayISO } from "./schedule";
import { recentRead } from "./launch";
import type { SchoolItem, SchoolPlan } from "./school-v2";
import { supabase } from "./supabase/client";

type Week = {
  start: string;
  earlier: boolean;
  userId: string;
  items: SchoolItem[];
  plans: SchoolPlan[];
  completed: string[];
  versions: Record<string, string>;
};

export async function fetchWeek(offset: number): Promise<Week> {
  const { data, error } = await supabase().rpc("school_snapshot", {
    p_offset: offset,
  });
  if (
    error ||
    !data?.userId ||
    typeof data.start !== "string" ||
    !Array.isArray(data.plans) ||
    !Array.isArray(data.items) ||
    !Array.isArray(data.completed) ||
    !data.versions
  )
    throw Error("Could not load school data.");
  return data;
}

export const currentWeek = recentRead(() => fetchWeek(0), 15000, todayISO);
