"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Check, ChevronDown, LockKeyhole } from "lucide-react";
import type { CatalogItem } from "@/lib/catalog";
import { AccountLink } from "@/components/AccountLink";
import { initialsOf, PresentationCard } from "./PresentationCard";
import { errorsOf, isChanged, progress, saveStep, type Draft, type Errors } from "./profile";
import { StepFields } from "./StepFields";
import { nicheOptions, steps } from "./steps";
import styles from "./creator-profile.module.css";

const names = (list: typeof steps) => list.map(({ name }) => name.toLowerCase()).join(", ");
/** The steps a profile needs before review. Tax details are optional. */
const missingFrom = (saved: Draft) => steps.filter(({ key }) => key !== "taxes" && !progress(saved)[key]);

/** One question at a time, next to the card that brands will see. Each step is saved on its own. */
export function CardSteps({ initial, niches: catalog }: { initial: Draft; niches: CatalogItem[] }) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  // It opens at the first thing that is missing, or at the end.
  const [{ index, back }, setPlace] = useState(() => {
    const [first] = missingFrom(initial);
    return { index: first ? steps.indexOf(first) : steps.length, back: false };
  });
  const [attempts, setAttempts] = useState(0); // in this step
  const [refused, setRefused] = useState<Errors>({}); // by the API, until something changes
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false); // the card, on a phone
  const heading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const moved = useRef(false);

  const step = steps[index];
  const done = progress(saved);
  const unsaved = steps.filter(({ key }) => isChanged(key, draft, saved));
  const niches = nicheOptions(catalog);
  const errors: Errors = attempts && step ? { ...refused, ...errorsOf(step.key, draft) } : {};

  useEffect(() => {
    if (moved.current) heading.current?.focus({ preventScroll: true });
  }, [index]);

  useEffect(() => {
    if (attempts) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [attempts]);

  function update(changes: Partial<Draft>) {
    setRefused({});
    setDraft((current) => ({ ...current, ...changes }));
  }

  function go(next: number) {
    setOpen(false);
    if (next === index) return;
    moved.current = true;
    setAttempts(0);
    setRefused({});
    setPlace({ index: next, back: next < index });
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const { key } = step;
    if (done[key] && !isChanged(key, draft, saved)) return go(index + 1);
    if (Object.keys(errorsOf(key, draft)).length) return setAttempts(attempts + 1);
    setBusy(true);
    const result = await saveStep(key, draft, !done.profile);
    setBusy(false);
    if (result.errors) {
      setRefused(result.errors);
      setAttempts(attempts + 1);
      return;
    }
    setSaved((current) => ({ ...current, ...result.saved }));
    setDraft((current) => ({ ...current, ...result.fields }));
    go(index + 1);
  }

  if (!step) {
    const missing = missingFrom(saved);
    return (
      <div className={`mx-auto max-w-md px-4 pb-28 pt-10 sm:px-6 sm:pt-14 ${styles.fromRight}`}>
        <AccountLink unsaved={unsaved.length > 0} />
        <h1 ref={heading} tabIndex={-1} className="text-3xl font-extrabold tracking-tight outline-none sm:text-4xl">
          {missing.length ? "Your card is taking shape" : "This is how brands will see you"}
        </h1>
        <p className="mt-3 text-ink-muted">
          {missing.length ? `Still missing: ${names(missing)}.` : "Your profile is saved. Your test video and payment account come next, and we will open them here soon."} Tap
          any part to change it.
        </p>
        {unsaved.length > 0 && (
          <p role="status" className="mt-4 rounded-md bg-pending-bg px-3 py-2 text-sm text-pending">
            You have changes you have not saved in: {names(unsaved)}. Open it and press Continue to save them.
          </p>
        )}
        <div className="mt-8"><PresentationCard draft={draft} niches={niches} onPick={go} /></div>
        <h2 className="mt-10 flex items-center gap-2 font-bold"><LockKeyhole className="size-4" aria-hidden="true" />Only you can see this</h2>
        <ul className="mt-2 divide-y divide-line border-y border-line">
          {steps.map(({ key, name, isPrivate }, i) => isPrivate && (
            <li key={key} className="flex min-h-14 items-center gap-3">
              <span className={`grid size-5 shrink-0 place-items-center rounded-full border ${done[key] ? "border-paid bg-paid text-white" : "border-ink-faint"}`}>
                {done[key] && <Check className="size-3" strokeWidth={3} aria-hidden="true" />}
                <span className="sr-only">{done[key] ? "Done" : "Not done"}</span>
              </span>
              <span className="text-sm font-medium">{name}{key === "taxes" && !done.taxes && <span className="font-normal text-ink-muted"> · optional</span>}</span>
              <button type="button" onClick={() => go(i)} aria-label={`${done[key] ? "Edit" : "Complete"} ${name.toLowerCase()}`}
                className="btn ml-auto px-3 text-action">
                {done[key] ? "Edit" : "Complete"}
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  // The other steps need a profile to belong to.
  const card = { draft, niches, active: step.key, onPick: done.profile && !busy ? go : undefined };
  return (
    <div className="mx-auto grid max-w-5xl gap-x-16 px-4 pb-28 pt-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:pt-14">
      <div className="mx-auto w-full max-w-xl lg:mx-0">
        <AccountLink unsaved={unsaved.length > 0} />
        <ol className="flex gap-1.5" aria-label="Steps">
          {steps.map(({ key, name }, i) => (
            <li key={key} className="h-1.5 flex-1 overflow-hidden rounded-full bg-line" aria-current={i === index ? "step" : undefined}>
              <span className="sr-only">{name}</span>
              <span className={`block h-full origin-left rounded-full bg-action ${styles.fill}`} style={{ transform: `scaleX(${i < index ? 1 : i === index ? 0.5 : 0})` }} />
            </li>
          ))}
        </ol>

        <div className="mt-5 lg:hidden">
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="card flex w-full cursor-pointer items-center gap-3 p-2.5 text-left">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-lime font-display text-sm font-extrabold">{initialsOf(draft)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{draft.display_name.trim() || "Your card"}</span>
              <span className="block truncate text-[13px] text-ink-muted">{draft.tagline.trim() || "It fills in as you type"}</span>
            </span>
            <span className="text-[13px] font-medium text-action">{open ? "Close" : "View card"}</span>
            <ChevronDown className={`size-4 text-action transition-transform duration-200 ease-out motion-reduce:transition-none ${open ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
          {open && <div className={`mt-3 ${styles.appear}`}><PresentationCard {...card} /></div>}
        </div>

        <div key={index} className={back ? styles.fromLeft : styles.fromRight}>
          <form ref={form} onSubmit={submit} noValidate className="pt-8 lg:pt-12">
            {step.isPrivate && <p className="mb-3 flex items-center gap-1.5 text-sm font-medium text-ink-muted"><LockKeyhole className="size-4" aria-hidden="true" />Not shown on your card</p>}
            <h1 ref={heading} tabIndex={-1} className="text-3xl font-extrabold tracking-tight outline-none sm:text-4xl">{step.title}</h1>
            <p className="mt-3 text-ink-muted">{step.text}</p>
            <fieldset disabled={busy} className="min-w-0">
              <legend className="sr-only">{step.name}</legend>
              <div className="mt-8 space-y-6"><StepFields step={step.key} {...{ niches, draft, update, errors }} /></div>
              {errors.form && <p role="alert" className="mt-6 rounded-md bg-error-bg px-3 py-2 text-sm text-error">{errors.form}</p>}
              <div className="mt-10 flex flex-wrap items-center gap-3">
                <button type="submit" className="btn btn-accent px-7">{busy ? "Saving..." : "Continue"}</button>
                {index > 0 && !done[step.key] && <button type="button" onClick={() => go(index + 1)} className="btn px-3 text-ink-muted hover:text-ink">
                  {step.key === "taxes" ? "I don't have an RFC" : "Do it later"}
                </button>}
                {index > 0 && <button type="button" onClick={() => go(index - 1)} className="btn ml-auto px-3 text-ink-muted hover:text-ink">
                  <ArrowLeft className="size-4" aria-hidden="true" />Back
                </button>}
              </div>
            </fieldset>
          </form>
        </div>
      </div>

      <aside className="hidden lg:block">
        <div className="sticky top-24">
          <div className={`transition-opacity duration-200 ease-out motion-reduce:transition-none ${step.isPrivate ? "opacity-45" : ""}`}>
            <PresentationCard {...card} />
          </div>
          <p className="mt-4 flex items-center justify-center gap-1.5 text-[13px] text-ink-muted">
            {step.isPrivate ? <><LockKeyhole className="size-3.5" aria-hidden="true" />What you write here is not on the card.</> : "This is how brands will see you."}
          </p>
        </div>
      </aside>
    </div>
  );
}
