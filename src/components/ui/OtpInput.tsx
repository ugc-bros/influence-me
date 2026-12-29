"use client";

import { useEffect, useRef } from "react";
import styles from "./ui.module.css";

const OTP_LENGTH = 6;

export function OtpInput({
  id,
  label,
  hideLabel,
  value,
  onChange,
  onComplete,
  hint,
  error,
  disabled,
  autoFocus,
}: {
  id: string;
  label: string;
  hideLabel?: boolean;
  value: string;
  onChange: (next: string) => void;
  onComplete?: (code: string) => void;
  hint?: string;
  error?: string | null;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: OTP_LENGTH }, (_, index) => value[index] ?? "");
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null]
    .filter(Boolean)
    .join(" ");

  useEffect(() => {
    if (autoFocus) {
      refs.current[0]?.focus();
    }
  }, [autoFocus]);

  function commit(nextRaw: string, focusIndex?: number) {
    const cleaned = nextRaw.replace(/\D/g, "").slice(0, OTP_LENGTH);
    onChange(cleaned);
    if (typeof focusIndex === "number") {
      const target = Math.max(0, Math.min(OTP_LENGTH - 1, focusIndex));
      refs.current[target]?.focus();
    }
    if (cleaned.length === OTP_LENGTH) {
      onComplete?.(cleaned);
    }
  }

  function handleChange(index: number, raw: string) {
    const onlyDigits = raw.replace(/\D/g, "");
    if (!onlyDigits) {
      const next = digits.slice();
      next[index] = "";
      commit(next.join(""));
      return;
    }

    if (onlyDigits.length > 1) {
      const next = digits.slice();
      for (let offset = 0; offset < onlyDigits.length && index + offset < OTP_LENGTH; offset++) {
        next[index + offset] = onlyDigits[offset];
      }
      const joined = next.join("");
      commit(joined, Math.min(index + onlyDigits.length, OTP_LENGTH - 1));
      return;
    }

    const next = digits.slice();
    next[index] = onlyDigits[0];
    commit(next.join(""), Math.min(index + 1, OTP_LENGTH - 1));
  }

  function handleKeyDown(index: number, event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace") {
      if (digits[index]) {
        const next = digits.slice();
        next[index] = "";
        commit(next.join(""));
        event.preventDefault();
      } else if (index > 0) {
        const next = digits.slice();
        next[index - 1] = "";
        commit(next.join(""), index - 1);
        event.preventDefault();
      }
    } else if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      refs.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      event.preventDefault();
      refs.current[index + 1]?.focus();
    }
  }

  function handlePaste(event: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    event.preventDefault();
    commit(pasted, Math.min(pasted.length, OTP_LENGTH - 1));
  }

  return (
    <div className={styles.field}>
      <label
        htmlFor={`${id}-0`}
        className={hideLabel ? "sr-only" : styles.label}
      >
        {label}
      </label>
      <div className={styles.otpGroups} role="group" aria-label={label}>
        {[0, 3].map((groupStart) => (
          <div key={groupStart} className={styles.otpTriple}>
            {digits.slice(groupStart, groupStart + 3).map((digit, offset) => {
              const index = groupStart + offset;
              return (
                <input
                  key={index}
                  ref={(el) => {
                    refs.current[index] = el;
                  }}
                  id={`${id}-${index}`}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete={index === 0 ? "one-time-code" : "off"}
                  maxLength={OTP_LENGTH}
                  value={digit}
                  disabled={disabled}
                  aria-label={`Digit ${index + 1} of ${OTP_LENGTH}`}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={describedBy || undefined}
                  data-filled={digit ? "true" : undefined}
                  className={styles.otpCell}
                  onFocus={(event) => event.currentTarget.select()}
                  onChange={(event) => handleChange(index, event.target.value)}
                  onKeyDown={(event) => handleKeyDown(index, event)}
                  onPaste={handlePaste}
                />
              );
            })}
          </div>
        ))}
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
