"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Check, ChevronDown, Plus, Search } from "lucide-react";
import styles from "./ComboboxSelect.module.css";

export interface ComboboxOption {
  value: string;
  label: string;
  prefix?: string;
  meta?: string;
  keywords?: string;
}

export function ComboboxSelect({
  id,
  value,
  options,
  onChange,
  placeholder,
  searchPlaceholder,
  emptyLabel,
  disabled = false,
  allowCustom = false,
  customActionPrefix = "Use",
  ariaLabel,
}: {
  id?: string;
  value: string;
  options: readonly ComboboxOption[];
  onChange: (nextValue: string) => void;
  placeholder: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  disabled?: boolean;
  allowCustom?: boolean;
  customActionPrefix?: string;
  ariaLabel?: string;
}) {
  const fallbackId = useId();
  const triggerId = id ?? fallbackId;
  const listboxId = `${triggerId}-listbox`;

  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<"bottom" | "top">("bottom");
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  function computePlacement(): "bottom" | "top" {
    const el = triggerRef.current;
    if (!el || typeof window === "undefined") return "bottom";
    const rect = el.getBoundingClientRect();
    let boundTop = 12;
    let boundBottom = window.innerHeight - 12;

    let parent = el.parentElement;
    while (parent && parent !== document.body) {
      const ov = window.getComputedStyle(parent).overflowY;
      if (
        ov === "auto" ||
        ov === "scroll" ||
        ov === "hidden" ||
        ov === "clip"
      ) {
        const pRect = parent.getBoundingClientRect();
        boundTop = Math.max(boundTop, pRect.top + 8);
        boundBottom = Math.min(boundBottom, pRect.bottom - 8);
        break;
      }
      parent = parent.parentElement;
    }

    const spaceBelow = boundBottom - rect.bottom;
    const spaceAbove = rect.top - boundTop;
    const minNeeded = 255;
    return spaceBelow < minNeeded && spaceAbove > spaceBelow ? "top" : "bottom";
  }

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value],
  );

  const filtered = useMemo(() => {
    const q = query
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (!q) return options;
    return options.filter((opt) => {
      const hay = `${opt.label} ${opt.meta ?? ""} ${opt.keywords ?? ""}`
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      return hay.includes(q);
    });
  }, [options, query]);

  const trimmedQuery = query.trim();
  const canUseCustom =
    allowCustom &&
    trimmedQuery.length >= 2 &&
    !filtered.some(
      (opt) => opt.label.toLowerCase() === trimmedQuery.toLowerCase(),
    );

  // Close when clicking outside
  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  // Focus search input when opening & recalculate placement on viewport scroll/resize
  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      searchRef.current?.focus();
    });
    const onReflow = () => setPlacement(computePlacement());
    window.addEventListener("resize", onReflow, { passive: true });
    window.addEventListener("scroll", onReflow, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", onReflow);
      window.removeEventListener("scroll", onReflow, true);
    };
  }, [open]);

  function selectValue(next: string) {
    onChange(next);
    setOpen(false);
    setQuery("");
    triggerRef.current?.focus();
  }

  function handleSearchKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    const total = filtered.length + (canUseCustom ? 1 : 0);
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (total > 0) setActiveIndex((prev) => (prev + 1) % total);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (total > 0) setActiveIndex((prev) => (prev - 1 + total) % total);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex < filtered.length && filtered[activeIndex]) {
        selectValue(filtered[activeIndex].value);
      } else if (canUseCustom) {
        selectValue(trimmedQuery);
      }
    }
  }

  const displayLabel = selectedOption ? selectedOption.label : value;

  return (
    <div ref={rootRef} className={styles.wrap}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => {
            const next = !prev;
            if (next) {
              setPlacement(computePlacement());
              setQuery("");
              setActiveIndex(0);
            }
            return next;
          });
        }}
        className={[
          styles.trigger,
          open ? styles.triggerOpen : "",
          disabled ? styles.triggerDisabled : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <span className={styles.valueRow}>
          {selectedOption?.prefix && (
            <span className={styles.prefix} aria-hidden="true">
              {selectedOption.prefix}
            </span>
          )}
          <span
            className={displayLabel ? styles.valueText : styles.placeholderText}
          >
            {displayLabel || placeholder}
          </span>
        </span>
        <ChevronDown
          size={17}
          className={[styles.chevron, open ? styles.chevronOpen : ""]
            .filter(Boolean)
            .join(" ")}
          aria-hidden="true"
        />
      </button>

      <div
        className={[
          styles.popover,
          placement === "top" ? styles.popoverTop : "",
        ]
          .filter(Boolean)
          .join(" ")}
        hidden={!open || disabled}
        inert={!open || disabled}
      >
          <div className={styles.searchWrap}>
            <Search size={15} className={styles.searchIcon} aria-hidden="true" />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder={searchPlaceholder ?? placeholder}
              className={styles.searchInput}
            />
          </div>

          <ul id={listboxId} role="listbox" className={styles.list}>
            {filtered.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isActive = idx === activeIndex;
              return (
                <li
                  key={opt.value}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectValue(opt.value);
                  }}
                  className={[
                    styles.option,
                    isSelected ? styles.optionSelected : "",
                    isActive ? styles.optionActive : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <span className={styles.optionLeft}>
                    {opt.prefix && (
                      <span className={styles.prefix} aria-hidden="true">
                        {opt.prefix}
                      </span>
                    )}
                    <span className={styles.optionLabel}>{opt.label}</span>
                    {opt.meta && (
                      <span className={styles.optionMeta}>{opt.meta}</span>
                    )}
                  </span>
                  {isSelected && (
                    <Check
                      size={15}
                      strokeWidth={2.8}
                      className={styles.checkIcon}
                      aria-hidden="true"
                    />
                  )}
                </li>
              );
            })}

            {canUseCustom && (
              <li
                role="option"
                aria-selected={false}
                onMouseEnter={() => setActiveIndex(filtered.length)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectValue(trimmedQuery);
                }}
                className={[
                  styles.option,
                  styles.optionCustom,
                  activeIndex === filtered.length ? styles.optionActive : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <span className={styles.optionLeft}>
                  <Plus size={15} aria-hidden="true" />
                  <span className={styles.optionLabel}>
                    {customActionPrefix} &ldquo;{trimmedQuery}&rdquo;
                  </span>
                </span>
              </li>
            )}

            {filtered.length === 0 && !canUseCustom && (
              <li className={styles.emptyState}>
                {emptyLabel ?? "No matches found"}
              </li>
            )}
          </ul>
      </div>
    </div>
  );
}
