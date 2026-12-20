import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import type { SessionScope } from "@/lib/launch";
import { recentRead } from "@/lib/launch";
import { valid, type Schedule } from "./model";

const fields = "items,revision,day,done";
const empty: Schedule = { items: [], revision: 0, day: "", done: [] };
const reads = recentRead(async () => {
  const { data, error } = await supabase()
    .from("home_routine")
    .select(fields)
    .limit(1);
  if (error) throw error;
  const row: Schedule = data[0] ?? empty;
  if (
    !Array.isArray(row.items) ||
    !valid(row.items) ||
    !Array.isArray(row.done)
  )
    throw Error("Invalid schedule");
  return row;
});
export function useRoutine(scope: SessionScope | null) {
  const [data, setData] = useState<Schedule | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0),
    writing = useRef(false);
  const load = useCallback(
    async (refresh = true) => {
      if (!scope || writing.current) return;
      const key = ++generation.current;
      try {
        const row = await reads.read(scope, refresh);
        if (key === generation.current) {
          setData(row);
          setError(false);
        }
      } catch {
        if (key === generation.current) setError(true);
      }
    },
    [scope],
  );
  useEffect(() => {
    void load(false);
    const resume = () => {
      if (!document.hidden) void load();
    };
    window.addEventListener("focus", resume);
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      generation.current++;
      window.removeEventListener("focus", resume);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [load]);
  async function save(next: Schedule) {
    if (!scope || !data || writing.current || next.revision !== data.revision)
      return false;
    writing.current = true;
    generation.current++;
    setBusy(true);
    setError(false);
    const row = { ...next, revision: data.revision + 1 };
    reads.invalidate(scope);
    setData(row);
    try {
      const table = supabase().from("home_routine");
      const write = data.revision
        ? table
            .update(row)
            .eq("user_id", scope.user)
            .eq("revision", data.revision)
        : table.insert({ ...row, user_id: scope.user });
      const reply = await write.select(fields);
      if (reply.error || reply.data?.length !== 1)
        throw Error("Routine not saved");
      setData(reply.data[0]);
      return true;
    } catch {
      setData(data);
      setError(true);
      return false;
    } finally {
      writing.current = false;
      setBusy(false);
      reads.invalidate(scope);
    }
  }
  return { data, save, busy, error, retry: () => void load() };
}
