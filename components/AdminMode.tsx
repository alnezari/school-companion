"use client";
import { useLang } from "@/lib/lang";
import {
  Fragment,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { SessionScope } from "@/lib/launch";
import { supabase } from "@/lib/supabase/client";
import { AdminPin } from "./AdminPin";
import { ADMIN_COOKIE, UNLOCK_COOKIE } from "@/lib/admin";
import { Mark } from "./KidTop";

const Mode = createContext({
  scope: null as SessionScope | null,
  unlocked: false,
  ready: false,
  toggle: () => {},
});
export const useAdmin = () => useContext(Mode);
function savedUser() {
  return document.cookie
    .split("; ")
    .find((s) => s.startsWith(ADMIN_COOKIE + "="))
    ?.split("=")[1];
}
function verifiedDevice(id: string) {
  try {
    return (
      !!id &&
      savedUser() === id &&
      !localStorage.getItem(ADMIN_COOKIE)?.startsWith("locked:") &&
      !!localStorage.getItem("taym.admin-pin.v1." + id)
    );
  } catch {
    return false;
  }
}
function rotateUnlock(open: boolean) {
  document.cookie =
    UNLOCK_COOKIE +
    "=" +
    (open ? crypto.randomUUID() : "") +
    "; Path=/; SameSite=Strict; Max-Age=" +
    (open ? 31536000 : 0) +
    (location.protocol === "https:" ? "; Secure" : "");
}
function remember(id: string) {
  rotateUnlock(!!id);
  document.cookie =
    ADMIN_COOKIE +
    "=" +
    id +
    "; Path=/; SameSite=Strict; Max-Age=" +
    (id ? 31536000 : 0) +
    (location.protocol === "https:" ? "; Secure" : "");
  try {
    localStorage.setItem(
      ADMIN_COOKIE,
      (id ? "open:" : "locked:") + crypto.randomUUID(),
    );
  } catch {}
}
export function AdminMode({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<string | null>(null);
  const active = useRef("");
  const [generation, setGeneration] = useState(0);
  const scope = useMemo(() => (user ? { user } : null), [user]);
  const [unlocked, setUnlocked] = useState(false);
  const [prompt, setPrompt] = useState(false);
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
      if (active.current && active.current !== id) {
        setPrompt(false);
        setGeneration((n) => n + 1);
      }
      active.current = id;
      setUser(id);
      const open = verifiedDevice(id);
      if (
        open &&
        !document.cookie
          .split("; ")
          .some((c) => c.startsWith(UNLOCK_COOKIE + "="))
      )
        rotateUnlock(true);
      setUnlocked(open);
      if (!id || event === "USER_UPDATED") setPrompt(false);
    });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    const sync = () => {
      // Focus can arrive after the auth callback but before the next render.
      const open = verifiedDevice(active.current);
      setUnlocked(open);
      if (open) setPrompt(false);
    };
    const storage = (event: StorageEvent) => {
      // A cookie update may reach another renderer after the storage event.
      // An explicit lock is final. Never grant access from the signal alone.
      if (event.key === ADMIN_COOKIE && event.newValue?.startsWith("locked:")) {
        setUnlocked(false);
        setPrompt(false);
      } else sync();
    };
    window.addEventListener("storage", storage);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pageshow", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("storage", storage);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pageshow", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);
  function toggle() {
    if (unlocked) {
      remember("");
      setUnlocked(false);
      return;
    }
    if (user) setPrompt(true);
  }
  return (
    <Mode.Provider value={{ scope, unlocked, ready: user !== null, toggle }}>
      <Fragment key={generation}>{children}</Fragment>
      {prompt && user && (
        <AdminPin
          key={user}
          user={user}
          close={() => setPrompt(false)}
          unlock={() => {
            remember(user);
            setUnlocked(true);
            setPrompt(false);
          }}
        />
      )}
    </Mode.Provider>
  );
}
export function AdminLock() {
  const ar = useLang()[0] === "ar";
  const { unlocked, toggle, ready } = useAdmin();
  return (
    <button
      type="button"
      disabled={!ready}
      className="pp-round"
      aria-label={
        ar
          ? unlocked
            ? "قفل وضع الوالدين"
            : "فتح وضع الوالدين"
          : unlocked
            ? "Lock parent access"
            : "Unlock parent access"
      }
      aria-pressed={unlocked}
      onClick={toggle}
    >
      <Mark name={unlocked ? "open" : "locked"} />
    </button>
  );
}
