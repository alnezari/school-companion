import { recentRead } from "../launch";
import { ADMIN_COOKIE } from "../admin";

export type Progress = {
  checked: string[];
  status: "in_progress" | "awaiting_review" | "earned";
  earned_at?: string | null;
};

export const adventures = recentRead(
  async (): Promise<{
    progress: Record<string, Progress>;
    reviewUntil: number;
  }> => {
    const result = await fetch("/api/quest", { cache: "no-store" });
    if (!result.ok) throw Error("Could not load progress.");
    const data = await result.json();
    if (
      !data.progress ||
      typeof data.progress !== "object" ||
      Array.isArray(data.progress)
    )
      throw Error("Could not load progress.");
    return data;
  },
  15000,
  () => {
    try {
      return localStorage.getItem(ADMIN_COOKIE) ?? "";
    } catch {
      return "";
    }
  },
);
