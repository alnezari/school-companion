"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { supabase } from "@/lib/supabase/client";
import { ADMIN_COOKIE, challenge } from "@/lib/admin";
import { kidBtn } from "./KidTop";

const Mode = createContext({ unlocked: false, ready: false, toggle: () => {} });
export const useAdmin = () => useContext(Mode);
function savedUser() {
  return document.cookie
    .split("; ")
    .find((s) => s.startsWith(ADMIN_COOKIE + "="))
    ?.split("=")[1];
}
function remember(id: string) {
  document.cookie =
    ADMIN_COOKIE +
    "=" +
    id +
    "; Path=/; SameSite=Strict; Max-Age=" +
    (id ? 31536000 : 0) +
    (location.protocol === "https:" ? "; Secure" : "");
  try {
    localStorage.setItem(ADMIN_COOKIE, crypto.randomUUID());
  } catch {}
}
export function AdminMode({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [prompt, setPrompt] = useState<ReturnType<typeof challenge> | null>(
    null,
  );
  const [wrong, setWrong] = useState(false);
  useEffect(() => {
    // Retire the old per-device family password verifier on first visit.
    try {
      localStorage.removeItem("taym.family-lock.v1");
      sessionStorage.removeItem("taym.school-v2.parent");
      sessionStorage.removeItem("parent_unlocked");
    } catch {}
    const {
      data: { subscription },
    } = supabase().auth.onAuthStateChange((event, session) => {
      const id = session?.user.id ?? "";
      if (
        event === "SIGNED_OUT" ||
        event === "USER_UPDATED" ||
        (savedUser() && savedUser() !== id)
      )
        remember("");
      setUser(id);
      setUnlocked(!!id && savedUser() === id);
      if (!id) setPrompt(null);
    });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    const sync = () => setUnlocked(!!user && savedUser() === user);
    window.addEventListener("storage", sync);
    window.addEventListener("pageshow", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("pageshow", sync);
      window.removeEventListener("focus", sync);
    };
  }, [user]);
  function toggle() {
    if (unlocked) {
      remember("");
      setUnlocked(false);
      return;
    }
    setWrong(false);
    setPrompt(challenge());
  }
  return (
    <Mode.Provider value={{ unlocked, ready: user !== null, toggle }}>
      {children}
      {prompt && (
        <div
          className="smooth-backdrop fixed inset-0 z-[110] grid place-items-center bg-black/40 p-4"
          onClick={() => setPrompt(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Parent access"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Escape") setPrompt(null);
            }}
            onSubmit={(e) => {
              e.preventDefault();
              if (
                !user ||
                new FormData(e.currentTarget).get("answer") !== prompt.answer
              ) {
                setWrong(true);
                e.currentTarget.reset();
                return;
              }
              remember(user);
              setUnlocked(true);
              setPrompt(null);
            }}
            className="smooth-dialog w-full max-w-sm rounded-2xl bg-white p-5"
          >
            <label className="block text-xl font-bold" dir="ltr">
              {prompt.question} = ?
              <input
                autoFocus
                required
                inputMode="numeric"
                name="answer"
                autoComplete="off"
                className="mt-4 w-full rounded-xl border border-line p-3"
              />
            </label>
            {wrong && (
              <p role="alert" className="mt-2 text-red">
                Try again
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className={kidBtn}
                onClick={() => setPrompt(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-accent px-4 text-white"
              >
                Unlock
              </button>
            </div>
          </form>
        </div>
      )}
    </Mode.Provider>
  );
}
export function AdminLock() {
  const { unlocked, toggle, ready } = useAdmin();
  return (
    <button
      type="button"
      disabled={!ready}
      className={kidBtn + " !px-3 !text-base"}
      aria-label={unlocked ? "Lock parent access" : "Unlock parent access"}
      aria-pressed={unlocked}
      onClick={toggle}
    >
      {unlocked ? "🔓" : "🔒"}
    </button>
  );
}
