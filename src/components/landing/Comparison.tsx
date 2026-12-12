"use client";

import { useState, type ReactNode } from "react";
import styles from "./Comparison.module.css";

// Keep all three totals in sight when only one detailed card fits across.
export function Comparison({ id, label, options, className, children }: {
  id: string;
  label: string;
  options: { name: string; value: string }[];
  className: string;
  children: ReactNode;
}) {
  const [selected, setSelected] = useState(0);
  return (
    <>
      <div className={styles.switcher} role="group" aria-label={label}>
        {options.map((option, index) => (
          <button type="button" key={option.name} aria-pressed={index === selected}
            aria-controls={id} onClick={() => setSelected(index)}>
            {option.name} <strong>{option.value}</strong>
          </button>
        ))}
      </div>
      <div id={id} className={`${className} ${styles.cards}`} data-current={selected}>
        {children}
      </div>
    </>
  );
}
