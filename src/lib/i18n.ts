"use client";

import { useSyncExternalStore } from "react";

export type Locale = "en" | "es";

const STORAGE_KEY = "onset-locale-v1";
const listeners = new Set<() => void>();
let cachedLocale: Locale = "en";
let initialized = false;

function readLocale(): Locale {
  if (typeof window === "undefined") return "en";
  if (!initialized) {
    initialized = true;
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === "es" || stored === "en") {
        cachedLocale = stored;
      }
    } catch {
      // Ignore storage access errors in private browsing.
    }
  }
  return cachedLocale;
}

export function setLocale(next: Locale) {
  if (cachedLocale === next && initialized) return;
  cachedLocale = next;
  initialized = true;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors.
    }
    document.documentElement.lang = next;
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }
  function onStorage(event: StorageEvent) {
    if (event.key === STORAGE_KEY) {
      initialized = false;
      readLocale();
      listener();
    }
  }
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useLocale(): [Locale, (next: Locale) => void] {
  const locale = useSyncExternalStore<Locale>(subscribe, readLocale, () => "en");
  return [locale, setLocale];
}
