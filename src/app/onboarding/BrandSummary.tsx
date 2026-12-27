"use client";

import { ArrowRight } from "lucide-react";
import { ButtonAccentIcon, OnsetButtonLink } from "@/components/ui";
import { options, steps, type Draft } from "@/lib/brand-onboarding";
import { useLocale } from "@/lib/i18n";
import { initialsOf } from "./creator-options";
import styles from "./CreatorOnboarding.module.css";

type Props = { saved: Draft; unsaved: typeof steps; onEdit: (index: number) => void };

/** The `plan` step until the campaign proposal exists: the answers, to check or change them. */
export function BrandSummary({ saved, unsaved, onEdit }: Props) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const nameOf = (field: keyof typeof options, key: string) => options[field].find(([option]) => option === key)?.[1][lang] ?? key;

  /** What each step saved, one line per answer. */
  function linesOf({ key }: (typeof steps)[number]) {
    if (key === "goal" || key === "experience") return [nameOf(key, saved[key])];
    if (key === "website") return [saved.website_url];
    if (key === "research") return [saved.category, saved.description];
    return [saved.target_age_ranges.map((age) => nameOf("target_age_ranges", age)).join(", "), saved.target_description];
  }

  return (
    <div className={styles.kitStage}>
      {unsaved.length > 0 && (
        <div role="status" className={styles.suggestionRow}>
          <span>{es ? "Tienes cambios sin guardar en:" : "You have unsaved changes in:"}</span>
          {unsaved.map((step) => (
            <button key={step.key} type="button" onClick={() => onEdit(steps.indexOf(step))} className={styles.suggestionChip}>{step.name[lang]}</button>
          ))}
        </div>
      )}
      <article aria-label={es ? "Tu marca" : "Your brand"} className="rounded-[26px] border-[1.5px] border-[#e5eaf6] bg-white p-5 shadow-[0_24px_56px_-30px_rgba(23,28,55,0.16)] sm:p-6">
        <div className={styles.kitIdentity}>
          <span className={styles.kitInitials} aria-hidden="true">{initialsOf(saved.name)}</span>
          <div className={styles.kitIdentityText}><strong className="break-words">{saved.name}</strong></div>
        </div>
        <ul className="mt-4 divide-y divide-line">
          {steps.map((step, index) => {
            const lines = linesOf(step).filter(Boolean);
            return (
              <li key={step.key} className="flex items-start gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm text-ink-muted">{step.name[lang]}</h2>
                  {lines.map((line, i) => <p key={i} className="mt-0.5 whitespace-pre-line break-words font-medium">{line}</p>)}
                  {!lines.length && <p className="mt-0.5 text-ink-muted">{es ? "Aún no lo agregas" : "Not added yet"}</p>}
                </div>
                <button type="button" onClick={() => onEdit(index)} className={styles.suggestionChip}
                  aria-label={`${es ? "Editar" : "Edit"} ${step.name[lang].toLowerCase()}`}>
                  {es ? "Editar" : "Edit"}
                </button>
              </li>
            );
          })}
        </ul>
      </article>
      <footer className={styles.actions}>
        <OnsetButtonLink href="/app/brand" variant="secondary" size="lg">{es ? "Ir a Brand Hub" : "Go to Brand Hub"}</OnsetButtonLink>
        <OnsetButtonLink href="/app/brand/campaigns/new" variant="primary" size="lg">
          <span>{es ? "Crear una campaña" : "Create a campaign"}</span>
          <ButtonAccentIcon><ArrowRight size={17} /></ButtonAccentIcon>
        </OnsetButtonLink>
      </footer>
    </div>
  );
}
