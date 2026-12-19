"use client";
import { useSyncExternalStore } from "react";
import type { Lang } from "./i18n";

const KEY = "lang";
let current: Lang = "en";
const listeners = new Set<() => void>();
function apply(value: Lang) {
  current = value;
  document.documentElement.lang = value;
  document.documentElement.dir = value === "ar" ? "rtl" : "ltr";
  for (const listener of listeners) listener();
}
function select(value: Lang) {
  apply(value);
  try {
    localStorage.setItem(KEY, value);
  } catch {}
}
function storage(e: StorageEvent) {
  if (e.key === KEY || e.key === null) apply(e.newValue === "ar" ? "ar" : "en");
}
function subscribe(fn: () => void) {
  if (!listeners.size) {
    window.addEventListener("storage", storage);
    try {
      apply(localStorage.getItem(KEY) === "ar" ? "ar" : "en");
    } catch {
      apply(current);
    }
  }
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (!listeners.size) window.removeEventListener("storage", storage);
  };
}
export function useLang(): [Lang, (l: Lang) => void] {
  const lang = useSyncExternalStore(
    subscribe,
    () => current,
    (): Lang => "en",
  );
  return [lang, select];
}
