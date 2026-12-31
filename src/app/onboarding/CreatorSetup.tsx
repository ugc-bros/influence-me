"use client";

import { startTransition, useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { loadAccount } from "@/app/login/account";
import { ButtonAccentIcon, OnsetButton } from "@/components/ui";
import type { CatalogItem } from "@/lib/catalog";
import {
  errorsOf, isChanged, isField, missingSteps, nextStep, progress, stepKeys, type Draft, type Errors, type Key,
} from "@/lib/creator-onboarding";
import { useLocale } from "@/lib/i18n";
import type { DisplayCurrency } from "@/lib/markets";
import { loadProfile, saveStep, type Loaded } from "./creator-api";
import { nicheOptions, steps } from "./creator-options";
import { CreatorFields } from "./CreatorFields";
import { CreatorKit, KitBuild } from "./CreatorKit";
import { CreatorReview } from "./CreatorReview";
import { FocusOptions, Loading, PlanPicker, SetupFrame, SetupPhase, Shell, STEP_VARIANTS, Title, usePlanCurrency } from "./CreatorParts";
import styles from "./CreatorOnboarding.module.css";

type Props = { userId: string; initialCurrency: DisplayCurrency; onSwitchToBrand: () => void };

/** The creator onboarding of a signed-in account. Unlike the demo, every step is saved in the API. */
export function CreatorSetup(props: Props) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    loadProfile().catch(() => ({ code: "internal" })).then((result) => { if (current) startTransition(() => setLoaded(result)); });
    return () => { current = false; };
  }, [attempt]);

  if (loaded && loaded.code === undefined) {
    return <SetupPhase key="loaded"><CreatorSteps {...props} initial={loaded.saved} catalog={loaded.niches} /></SetupPhase>;
  }
  return (
    <SetupPhase key="loading">
      <SetupFrame>
        <Loading code={loaded?.code} what={["your profile", "tu perfil"]} onRetry={() => { setLoaded(null); setAttempt(attempt + 1); }} />
      </SetupFrame>
    </SetupPhase>
  );
}

function CreatorSteps({ userId, initialCurrency, onSwitchToBrand, initial, catalog }: Props & { initial: Draft; catalog: CatalogItem[] }) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  // It opens at the first thing that is missing, or at the end.
  const [{ index, back, moved }, setPlace] = useState(() => {
    const [first] = missingSteps(initial);
    return { index: first ? stepKeys.indexOf(first) : stepKeys.length, back: false, moved: false };
  });
  const [attempts, setAttempts] = useState(0); // in this step
  const [refused, setRefused] = useState<Errors>({}); // by the API, until something changes
  const [busy, setBusy] = useState(false);
  const [building, setBuilding] = useState(false);
  const { currency, chooseCurrency, followCountry } = usePlanCurrency(initialCurrency);
  const stage = useRef<HTMLElement>(null);
  const form = useRef<HTMLFormElement>(null);

  const key: Key | undefined = stepKeys[index];
  const step = key && steps[key];
  const done = progress(saved);
  const exists = saved.username !== "";
  const niches = nicheOptions(catalog, es);
  const unsaved = stepKeys.filter((name) => isChanged(name, draft, saved));
  const errors: Errors = attempts && key ? { ...refused, ...errorsOf(key, draft) } : {};
  const names = [...stepKeys.map((name) => steps[name].name[lang]), "Media Kit"];

  useEffect(() => {
    if (attempts) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [attempts]);

  function update(changes: Partial<Draft>) {
    setRefused({});
    setDraft((current) => ({ ...current, ...changes }));
  }

  function go(next: number) {
    if (next === index) return;
    setAttempts(0);
    setRefused({});
    setBuilding(false);
    setPlace({ index: next, back: next < index, moved: true });
    stage.current?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  async function save(content = draft) {
    if (busy || !key) return;
    if (Object.keys(errorsOf(key, content)).length) return setAttempts(attempts + 1);
    // The goal waits for the profile, which is what keeps it.
    if (key === "focus" && !exists) return go(index + 1);
    if (done[key] && !isChanged(key, content, saved)) return go(nextStep(saved, index));
    setBusy(true);
    const result = await saveStep(key, content, saved);
    setBusy(false);
    const stored = { ...saved, ...result.saved };
    setSaved(stored);
    // A new creator: this gives the account the role that lets brands assign them work.
    if (!exists && stored.username) loadAccount(userId).catch(() => {});
    if (result.errors) {
      setRefused(result.errors);
      setAttempts(attempts + 1);
      return;
    }
    // Only what this step sent: the others may have changes to save.
    setDraft((current) => ({
      ...current, ...Object.fromEntries(Object.entries(stored).filter(([name]) => isField(key, name))),
    }));
    const next = nextStep(stored, index);
    go(next);
    if (next === stepKeys.length && missingSteps(saved).length > 0) setBuilding(true);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    save();
  }

  return (
    <Shell
      steps={names} step={index} stageRef={stage}
      isDone={(i) => (stepKeys[i] ? done[stepKeys[i]] : false)}
      canOpen={(i) => !busy && (exists || i <= 1)}
      onOpen={go}
      onBack={busy ? undefined : () => go(index - 1)}
      exit={{
        href: "/login", label: es ? "Mi cuenta" : "My account",
        confirm: unsaved.length ? (es ? "¿Salir sin guardar tus cambios?" : "Leave without saving your changes?") : undefined,
      }}
      onSwitchRole={exists ? undefined : onSwitchToBrand}
    >
      <AnimatePresence mode="wait" custom={back ? "back" : "forward"} initial={false}>
        <motion.div
          key={building ? "building" : index} custom={back ? "back" : "forward"} variants={STEP_VARIANTS} initial="enter" animate="center" exit="exit"
          className={building ? styles.buildStage : [styles.stageInner, key === "package" && styles.stageInnerWide, !key && styles.stageInnerKit].filter(Boolean).join(" ")}
        >
          {building && <KitBuild draft={saved} niches={niches} onReady={() => setBuilding(false)} />}
          {!building && (
            <header className={styles.heading}>
              <span className={styles.eyebrow}>
                ONSET STUDIO · {es ? "PASO" : "STEP"} {index + 1} {es ? "DE" : "OF"} {names.length}
              </span>
              <Title focus={moved}>{step ? step.title[lang] : es ? "Tu Media Kit va tomando forma." : "Your Media Kit is taking shape."}</Title>
              <p>{step ? step.text[lang] : es ? "Así te verán las marcas, con lo que ya guardaste." : "This is how brands will see you, with what you have saved."}</p>
              {step?.isPrivate && (
                <p className="flex items-center gap-1.5"><LockKeyhole size={15} aria-hidden="true" />{es ? "No sale en tu perfil" : "Not shown on your profile"}</p>
              )}
            </header>
          )}
          {!building && !key && <CreatorKit draft={saved} niches={niches} unsaved={unsaved} onOpen={(name) => go(stepKeys.indexOf(name))} />}
          {!building && !key && exists && <CreatorReview userId={userId} draft={saved} />}
          {!building && key && (
            <form ref={form} onSubmit={submit} noValidate>
              <fieldset disabled={busy} className="grid min-w-0 gap-5">
                <legend className="sr-only">{steps[key].name[lang]}</legend>
                {key === "focus" && (
                  <FocusOptions focus={draft.goal || null} onPick={(goal) => { update({ goal }); save({ ...draft, goal }); }} />
                )}
                {key === "package" && (
                  <PlanPicker interest plan={draft.plan || null} onPlan={(plan) => update({ plan })} months={draft.plan_months}
                    onMonths={(plan_months) => update({ plan_months })} currency={currency} onCurrency={chooseCurrency} focus={draft.goal || null} />
                )}
                <CreatorFields step={key} niches={niches} onCountry={followCountry} {...{ draft, update, errors }} />
                {errors.form && <p role="alert" className="rounded-md bg-error-bg px-3 py-2 text-sm text-error">{errors.form[lang]}</p>}
                <footer className={styles.actions}>
                  {exists && !done[key]
                    ? <button type="button" onClick={() => go(nextStep(saved, index))} className={styles.subtleTextBtn}>
                        {key === "taxes" ? (es ? "No tengo RFC" : "I don't have an RFC") : es ? "Hacerlo después" : "Do it later"}
                      </button>
                    : <span />}
                  {(key !== "focus" || draft.goal) && (
                    <OnsetButton type="submit" variant="primary" size="lg">
                      <span>{busy ? (es ? "Guardando..." : "Saving...") : es ? "Guardar y continuar" : "Save and continue"}</span>
                      <ButtonAccentIcon><ArrowRight size={17} /></ButtonAccentIcon>
                    </OnsetButton>
                  )}
                </footer>
              </fieldset>
            </form>
          )}
        </motion.div>
      </AnimatePresence>
    </Shell>
  );
}
