"use client";

import { useId, type ReactNode } from "react";
import { motion } from "motion/react";
import styles from "./SegmentedControl.module.css";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  count?: number;
  icon?: ReactNode;
}

export type SegmentedVariant = "pill" | "studio";
export type SegmentedSize = "sm" | "md";

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  fullWidth = false,
  variant = "pill",
  size = "md",
  role = "group",
  className = "",
}: {
  label: string;
  value: T;
  options: readonly SegmentOption<T>[];
  onChange: (next: T) => void;
  fullWidth?: boolean;
  variant?: SegmentedVariant;
  size?: SegmentedSize;
  role?: "group" | "tablist";
  className?: string;
}) {
  const layoutGroupId = useId();

  return (
    <motion.div
      layoutScroll
      role={role}
      aria-label={label}
      className={[
        styles.rail,
        variant === "studio" ? styles.railStudio : styles.railPill,
        size === "sm" ? styles.sizeSm : styles.sizeMd,
        fullWidth ? styles.fullWidth : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role={role === "tablist" ? "tab" : undefined}
            aria-selected={role === "tablist" ? active : undefined}
            aria-pressed={role === "group" ? active : undefined}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              // On phones the rail scrolls; keep the chosen option in sight.
              e.currentTarget.scrollIntoView({ inline: "center", block: "nearest" });
              onChange(option.value);
            }}
            className={[styles.btn, active ? styles.btnActive : ""]
              .filter(Boolean)
              .join(" ")}
          >
            {active && (
              <motion.span
                layoutId={`seg-thumb-${layoutGroupId}`}
                className={styles.thumb}
                transition={{
                  type: "spring",
                  stiffness: 520,
                  damping: 38,
                  mass: 0.78,
                }}
                aria-hidden="true"
              />
            )}
            <span className={styles.btnContent}>
              {option.icon && (
                <span className={styles.icon} aria-hidden="true">
                  {option.icon}
                </span>
              )}
              <span>{option.label}</span>
              {option.count !== undefined && (
                <span
                  className={[styles.count, active ? styles.countActive : ""]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {option.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </motion.div>
  );
}
