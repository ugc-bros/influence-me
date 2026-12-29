import type { InputHTMLAttributes, ReactNode } from "react";
import styles from "./ui.module.css";

export function TextField({
  id,
  label,
  hint,
  error,
  leadingIcon,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  hint?: string;
  error?: string | null;
  leadingIcon?: ReactNode;
}) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={`${styles.field} ${className ?? ""}`.trim()}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <div className={styles.inputWrap}>
        {leadingIcon && (
          <span className={styles.inputIcon} aria-hidden="true">
            {leadingIcon}
          </span>
        )}
        <input
          id={id}
          {...props}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={`${styles.input} ${leadingIcon ? styles.inputWithIcon : ""}`.trim()}
        />
      </div>
      {error && (
        <p id={errorId} className={styles.fieldError} role="alert">
          {error}
        </p>
      )}
      {hint && !error && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
    </div>
  );
}
