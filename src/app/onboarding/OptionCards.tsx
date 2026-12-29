"use client";

import { Check, ChevronRight, type LucideIcon } from "lucide-react";
import styles from "./CreatorOnboarding.module.css";

export type Option<Id extends string> = {
  id: Id; icon: LucideIcon; iconBg: string; iconColor: string; title: string; tag?: string; sub: string;
};

/** The cards of the onboarding: choosing one is enough to go on. */
export function OptionCards<Id extends string>({ options, chosen, onPick }: {
  options: Option<Id>[]; chosen: string | null; onPick: (id: Id) => void;
}) {
  return (
    <div className={styles.optionStack}>
      {options.map(({ id, icon: Icon, iconBg, iconColor, title, tag, sub }) => {
        const selected = chosen === id;
        return (
          <button key={id} type="button" aria-pressed={selected} onClick={() => onPick(id)}
            className={selected ? `${styles.optionCard} ${styles.optionCardSelected}` : styles.optionCard}>
            <span className={styles.optionIcon} style={selected ? undefined : { background: iconBg, color: iconColor }} aria-hidden="true">
              <Icon size={21} strokeWidth={2.1} />
            </span>
            <span className={styles.optionCopy}>
              <span className={styles.optionTitleRow}>
                <strong>{title}</strong>
                {tag && <span className={styles.optionTag}>{tag}</span>}
              </span>
              <span className={styles.optionSub}>{sub}</span>
            </span>
            <span className={styles.optionChevronWrap} aria-hidden="true">
              {selected ? <Check size={16} strokeWidth={3} /> : <ChevronRight size={17} />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
