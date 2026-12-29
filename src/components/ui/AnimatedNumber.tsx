"use client";

import { useEffect, useRef, useState } from "react";

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

/**
 * Smooth 60fps eased numeric counter updating textContent directly via rAF
 * (zero React re-renders per frame, zero 1-frame end-value flash, zero SSR hydration mismatch).
 */
export function AnimatedNumber({
  value,
  format,
  duration = 440,
  className,
}: {
  value: number;
  format: (n: number) => string;
  duration?: number;
  className?: string;
}) {
  const [initialText] = useState(() => format(value));
  const spanRef = useRef<HTMLSpanElement>(null);
  const currentRef = useRef<number>(value);
  const formatRef = useRef(format);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    formatRef.current = format;
  }, [format]);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    const from = currentRef.current;
    const to = value;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (reducedMotion || Math.abs(to - from) < 0.0001) {
      currentRef.current = to;
      el.textContent = formatRef.current(to);
      return;
    }

    const startTime = performance.now();
    const delta = to - from;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = easeOutQuart(progress);
      const next = progress >= 1 ? to : from + delta * eased;
      currentRef.current = next;
      if (spanRef.current) {
        spanRef.current.textContent = formatRef.current(next);
      }
      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [value, duration]);

  return (
    <span
      ref={spanRef}
      className={className}
      style={{ fontVariantNumeric: "tabular-nums" }}
    >
      {initialText}
    </span>
  );
}
