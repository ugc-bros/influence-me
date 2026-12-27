"use client";

import { useSyncExternalStore } from "react";
import { CREATOR_BENCH } from "./creator-bench";
import {
  DEFAULT_BRAND_DEMO,
  readBrandDemo,
  subscribeBrandDemo,
  type Text,
} from "./brand-demo";

export function useBrandDemo() {
  return useSyncExternalStore(subscribeBrandDemo, readBrandDemo, () => DEFAULT_BRAND_DEMO);
}

// Static pages are prerendered, so the server renders a fixed day and the
// browser switches to the real one right after hydration.
const SERVER_DAY = "2026-12-26";
const noop = () => () => {};

function localDayKey() {
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${m}-${d}`;
}

export function useToday() {
  const key = useSyncExternalStore(noop, localDayKey, () => SERVER_DAY);
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function dayDate(today: Date, offset: number) {
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
}

export function fmtDay(date: Date, es: boolean) {
  return date
    .toLocaleDateString(es ? "es-MX" : "en-US", { day: "numeric", month: "short" })
    .replace(".", "");
}

export function fmtWeekday(date: Date, es: boolean) {
  return date
    .toLocaleDateString(es ? "es-MX" : "en-US", { weekday: "short", day: "numeric" })
    .replace(".", "")
    .replace(",", "");
}

// Both languages at once, for labels built inside the data layer.
export function dayText(today: Date, offset: number): Text {
  const date = dayDate(today, offset);
  return { en: fmtDay(date, false), es: fmtDay(date, true) };
}

export function relativeDay(offset: number, es: boolean, today: Date) {
  if (offset === 0) return es ? "hoy" : "today";
  if (offset === 1) return es ? "mañana" : "tomorrow";
  if (offset === -1) return es ? "ayer" : "yesterday";
  return fmtDay(dayDate(today, offset), es);
}

export function creatorOf(handle: string) {
  return CREATOR_BENCH.find((c) => c.handle === handle);
}

// The URL hash, read without a hydration mismatch. Used for tabs and for
// deep links such as /app/brand/reviews#ugc-hook-2.
function subscribeHash(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

export function useHash() {
  return useSyncExternalStore(
    subscribeHash,
    () => decodeURIComponent(window.location.hash.slice(1)),
    () => "",
  );
}

export function replaceHash(value: string) {
  const url = `${window.location.pathname}${window.location.search}${value ? `#${value}` : ""}`;
  window.history.replaceState(window.history.state, "", url);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}
