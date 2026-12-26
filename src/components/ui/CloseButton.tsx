"use client";

import { X } from "lucide-react";
import styles from "./CloseButton.module.css";

export function CloseButton({
  onClick,
  label = "Close",
  disabled = false,
  className = "",
}: {
  onClick: () => void;
  label?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseDown={(e) => e.preventDefault()}
      disabled={disabled}
      aria-label={label}
      className={[styles.closeBtn, className].filter(Boolean).join(" ")}
    >
      <X size={18} strokeWidth={2.35} aria-hidden="true" />
    </button>
  );
}
