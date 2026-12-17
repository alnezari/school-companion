"use client";
import { useEffect, useState } from "react";
import { MotionConfig } from "motion/react";
import { SMOOTH } from "@/lib/motion";

function PullToRefresh() {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    const ios =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (!ios) return;
    let startX = 0,
      startY = 0,
      distance = 0,
      active = false,
      claimed = false;
    function reset() {
      active = false;
      claimed = false;
      distance = 0;
      setPull(0);
    }
    function start(e: TouchEvent) {
      reset();
      if (
        e.touches.length !== 1 ||
        window.scrollY > 1 ||
        !(e.target instanceof Element)
      )
        return;
      if (
        e.target.closest(
          "input,textarea,select,[contenteditable],[draggable=true],[role=dialog],[aria-modal=true],canvas",
        ) ||
        document.querySelector("dialog[open],[aria-modal=true]")
      )
        return;
      for (
        let el: Element | null = e.target;
        el && el !== document.body;
        el = el.parentElement
      ) {
        const style = getComputedStyle(el);
        if (
          el.scrollHeight > el.clientHeight + 2 &&
          /auto|scroll/.test(style.overflowY)
        )
          return;
        if (style.position === "fixed" || style.touchAction === "none") return;
      }
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      active = true;
    }
    function move(e: TouchEvent) {
      if (!active) return;
      if (e.touches.length !== 1 || window.scrollY > 1) {
        reset();
        return;
      }
      const dx = e.touches[0].clientX - startX,
        dy = e.touches[0].clientY - startY;
      if (!claimed) {
        if (dy < -8 || Math.abs(dx) > Math.max(12, dy)) {
          reset();
          return;
        }
        if (dy < 5) return;
        claimed = true;
      }
      if (e.cancelable) e.preventDefault();
      distance = Math.min(100, Math.max(0, dy * 0.85));
      setPull(distance);
    }
    function end(e: TouchEvent) {
      if (active && claimed && distance >= 55 && e.type === "touchend") {
        reset();
        setRefreshing(true);
        window.location.reload();
      } else reset();
    }
    document.addEventListener("touchstart", start, { passive: true });
    document.addEventListener("touchmove", move, {
      passive: false,
      capture: true,
    });
    document.addEventListener("touchend", end, { passive: true });
    document.addEventListener("touchcancel", end, { passive: true });
    return () => {
      document.removeEventListener("touchstart", start);
      document.removeEventListener("touchmove", move, true);
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", end);
    };
  }, []);
  if (!pull && !refreshing) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 z-[100] flex justify-center"
      style={{
        top: `calc(env(safe-area-inset-top, 0px) + ${Math.max(8, pull / 2)}px)`,
      }}
    >
      <div className="rounded-full bg-white px-4 py-2 text-sm font-bold text-ink shadow-md">
        {refreshing
          ? "Refreshing…"
          : pull >= 55
            ? "Release to refresh"
            : "↓ Pull to refresh"}
      </div>
    </div>
  );
}

/** Shared motion defaults and standalone iOS refresh gesture. */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={SMOOTH}>
      <PullToRefresh />
      {children}
    </MotionConfig>
  );
}
