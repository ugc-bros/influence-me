"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Globe } from "lucide-react";
import { useLocale, type Locale } from "@/lib/i18n";
import styles from "./LanguageSwitcher.module.css";

const LANGUAGES: { value: Locale; code: string; label: string }[] = [
  { value: "en", code: "EN", label: "English" },
  { value: "es", code: "ES", label: "Español" },
];

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const [locale, setLocale] = useLocale();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const current =
    LANGUAGES.find((lang) => lang.value === locale) ?? LANGUAGES[0];

  return (
    <div ref={rootRef} className={styles.wrap}>
      <button
        type="button"
        className={[styles.trigger, compact ? styles.triggerCompact : ""]
          .filter(Boolean)
          .join(" ")}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={locale === "es" ? "Cambiar idioma" : "Change language"}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Globe size={compact ? 14 : 15} aria-hidden="true" />
        <span>{current.code}</span>
        <ChevronDown
          size={compact ? 12 : 13}
          strokeWidth={2.5}
          aria-hidden="true"
          className={styles.chevron}
        />
      </button>

      <div
        role="listbox"
        aria-label={locale === "es" ? "Idioma" : "Language"}
        className={styles.menu}
        hidden={!open}
        inert={!open}
      >
        {LANGUAGES.map((lang) => {
          const active = lang.value === locale;
          return (
            <button
              key={lang.value}
              type="button"
              role="option"
              aria-selected={active}
              onClick={() => {
                setLocale(lang.value);
                setOpen(false);
              }}
              className={[styles.option, active ? styles.optionActive : ""]
                .filter(Boolean)
                .join(" ")}
            >
              <span className={styles.optionLeft}>
                <span className={styles.codePill}>{lang.code}</span>
                <span>{lang.label}</span>
              </span>
              {active && <Check size={15} strokeWidth={2.6} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
