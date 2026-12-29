import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import styles from "./ui.module.css";

export function Surface({
  padding = "lg",
  className = "",
  children,
}: {
  padding?: "none" | "md" | "lg";
  className?: string;
  children: ReactNode;
}) {
  const paddingClass =
    padding === "none"
      ? styles.surfacePaddingNone
      : padding === "md"
        ? styles.surfacePaddingMd
        : styles.surfacePaddingLg;
  return (
    <div className={`${styles.surface} ${paddingClass} ${className}`.trim()}>
      {children}
    </div>
  );
}

export function Divider({ label }: { label: string }) {
  return (
    <p className={styles.divider} aria-hidden="true">
      {label}
    </p>
  );
}

export type AlertTone = "error" | "info" | "warning" | "success";

export function Alert({
  tone = "info",
  children,
  className = "",
}: {
  tone?: AlertTone;
  children: ReactNode;
  className?: string;
}) {
  const toneClass =
    tone === "error"
      ? styles.alertError
      : tone === "warning"
        ? styles.alertWarning
        : tone === "success"
          ? styles.alertSuccess
          : styles.alertInfo;

  const Icon =
    tone === "error"
      ? AlertCircle
      : tone === "warning"
        ? TriangleAlert
        : tone === "success"
          ? CheckCircle2
          : Info;

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`${styles.alert} ${toneClass} ${className}`.trim()}
    >
      <Icon size={17} aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

export function Badge({
  tone = "neutral",
  children,
  className = "",
}: {
  tone?: "neutral" | "success" | "accent" | "lime";
  children: ReactNode;
  className?: string;
}) {
  const toneClass =
    tone === "success"
      ? styles.badgeSuccess
      : tone === "accent"
        ? styles.badgeAccent
        : tone === "lime"
          ? styles.badgeLime
          : styles.badgeNeutral;

  return (
    <span className={`${styles.badge} ${toneClass} ${className}`.trim()}>
      {children}
    </span>
  );
}
