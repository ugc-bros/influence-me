"use client";

import { startTransition, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { loadAccount } from "@/app/login/account";
import { loadBrands, type Loaded } from "@/components/BrandPage";
import { Notice } from "@/components/Notice";
import { ButtonAccentIcon, OnsetButton } from "@/components/ui";
import { callApi } from "@/lib/api-client";
import {
  bodyOf as newBrandBody, emptyForm, errorsOf as newBrandErrors, refusalOf as newBrandRefusal, type Brand, type FormErrors,
} from "@/lib/brand-form";
import { onboardingSteps } from "@/lib/brand-input";
import {
  bodyOf, draftOf, errorsOf, isAnswer, isChanged, planIndex, reachedIndex, refusalOf, resumeIndex, steps,
  type Changes, type Draft, type Errors, type FirstCampaign,
} from "@/lib/brand-onboarding";
import { useLocale } from "@/lib/i18n";
import { rememberedReferral, rememberReferral } from "@/lib/referral";
import { BrandFields, NewBrandFields } from "./BrandFields";
import { BrandPlan, DraftCampaign, FormError } from "./BrandPlan";
import { Loading, SetupFrame, SetupPhase, Shell, STEP_VARIANTS, Title } from "./CreatorParts";
import styles from "./CreatorOnboarding.module.css";

type Props = { userId: string; onSwitchToCreator: () => void };
type Open = { brandId: string; step: string; saved: Draft };
/** `new` has the brands the person belongs to without owning them. */
type Setup = { kind: "creator" | "finished" } | { kind: "new"; memberOf: string[] } | ({ kind: "open" } & Open);

async function loadSetup(): Promise<Loaded<Setup>> {
  const mine = await loadBrands();
  if (!mine.data) return mine;
  const { brands, isCreator } = mine.data;
  // The API decides who can answer. This only avoids a form that would be refused.
  const brand = brands.find(({ role }) => role === "owner");
  if (!brand) return { data: isCreator ? { kind: "creator" } : { kind: "new", memberOf: brands.map(({ name }) => name) } };
  const { id, onboarding_step: step } = brand;
  if (!step) return { data: { kind: "finished" } };
  const answers = await callApi<Partial<Draft>>(`/api/v1/brands/${id}/onboarding`);
  if (!answers.data) return { code: answers.code };
  return { data: { kind: "open", brandId: id, step, saved: draftOf({ ...brand, ...answers.data }) } };
}

/** The brand onboarding of a signed-in account. Unlike the demo, every step is saved in the API. */
export function BrandSetup(props: Props) {
  const [loaded, setLoaded] = useState<Loaded<Setup> | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    loadSetup().catch(() => ({ code: "internal" })).then((result) => { if (current) startTransition(() => setLoaded(result)); });
    return () => { current = false; };
  }, [attempt]);

  if (!loaded || loaded.code !== undefined) {
    return (
      <SetupPhase key="loading">
        <SetupFrame>
          <Loading code={loaded?.code} what={["your brand", "tu marca"]} onRetry={() => { setLoaded(null); setAttempt(attempt + 1); }} />
        </SetupFrame>
      </SetupPhase>
    );
  }
  return <SetupPhase key="loaded"><LoadedSetup {...props} setup={loaded.data} /></SetupPhase>;
}

function LoadedSetup({ setup, ...props }: Props & { setup: Setup }) {
  const es = useLocale()[0] === "es";
  const [created, setCreated] = useState<Open | null>(null);
  const [finished, setFinished] = useState(false);
  const [built, setBuilt] = useState<FirstCampaign | null>(null);
  const stepNames = useStepNames(es ? 1 : 0);

  if (setup.kind === "creator") {
    return (
      <Notice title={es ? "Esta cuenta es de creador" : "This is a creator's account"}>
        <p className="text-ink-muted">
          {es ? "Para crear una marca, cierra sesión en tu cuenta y entra con otro correo." : "To create a brand, sign out from your account and sign in with another email."}
        </p>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={props.onSwitchToCreator} className="btn btn-primary">{es ? "Ver mi perfil de creador" : "Open my creator profile"}</button>
          <Link href="/login" className="btn btn-secondary">{es ? "Mi cuenta" : "My account"}</Link>
        </div>
      </Notice>
    );
  }
  if (built) {
    return (
      <Shell brand steps={stepNames} step={stepNames.length - 1} isDone={() => true} canOpen={() => false} onOpen={() => {}} exit={false}>
        <DraftCampaign campaign={built} />
      </Shell>
    );
  }
  if (setup.kind === "finished" || finished) {
    return (
      <Notice title={es ? "Tu marca ya está configurada" : "Your brand is already set up"}>
        {/* It finished in another tab, or in a call whose answer never arrived. */}
        {finished && <p>{es ? "Tu primera campaña quedó guardada como borrador." : "Your first campaign is saved as a draft."}</p>}
        <p className="text-ink-muted">{es ? "Puedes cambiar sus datos en el perfil de tu marca." : "You can change its details in your brand profile."}</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/app/brand" className="btn btn-primary">{es ? "Ir a Brand Hub" : "Go to Brand Hub"}</Link>
          <Link href="/brand-profile" className="btn btn-secondary">{es ? "Perfil de tu marca" : "Brand profile"}</Link>
        </div>
      </Notice>
    );
  }
  const open = created ?? (setup.kind === "open" ? setup : null);
  if (open) return <BrandSteps key="steps" {...open} isNew={Boolean(created)} onFinished={() => setFinished(true)} onBuilt={setBuilt} />;
  return <NewBrand {...props} memberOf={setup.kind === "new" ? setup.memberOf : []} onCreated={setCreated} />;
}

function useStepNames(lang: 0 | 1) {
  return [["Your brand", "Tu marca"][lang], ...steps.map(({ name }) => name[lang]), ["Campaign", "Campaña"][lang]];
}

function Heading({ index, focus, title, text }: { index: number; focus: boolean; title: string; text: string }) {
  const es = useLocale()[0] === "es";
  return (
    <header className={styles.heading}>
      <span className={styles.eyebrow}>ONSET · {es ? "PASO" : "STEP"} {index + 1} {es ? "DE" : "OF"} {steps.length + 2}</span>
      <Title focus={focus}>{title}</Title>
      <p>{text}</p>
    </header>
  );
}

function Submit({ busy, label }: { busy: boolean; label: string }) {
  const es = useLocale()[0] === "es";
  return (
    <OnsetButton type="submit" variant="primary" size="lg">
      <span>{busy ? (es ? "Guardando..." : "Saving...") : label}</span>
      <ButtonAccentIcon><ArrowRight size={17} /></ButtonAccentIcon>
    </OnsetButton>
  );
}

/** Every answer belongs to a brand, so creating it comes first. */
function NewBrand({ userId, onSwitchToCreator, memberOf, onCreated }: Props & { memberOf: string[]; onCreated: (brand: Open) => void }) {
  const es = useLocale()[0] === "es";
  const [form, setForm] = useState(() => emptyForm(rememberedReferral()));
  const [errors, setErrors] = useState<FormErrors>({});
  const [busy, setBusy] = useState(false);
  const element = useRef<HTMLFormElement>(null);

  useEffect(() => {
    element.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [errors]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const invalid = newBrandErrors(form, true);
    if (Object.keys(invalid).length) return setErrors(invalid);
    setBusy(true);
    const { data: brand, code } = await callApi<Brand>("/api/v1/brands", newBrandBody(form, true)).catch(() => ({ data: undefined, code: "internal" }));
    setBusy(false);
    if (!brand) return setErrors(newBrandRefusal(code));
    rememberReferral("");
    // This gives the account the role of a brand.
    loadAccount(userId).catch(() => {});
    onCreated({ brandId: brand.id, step: brand.onboarding_step ?? onboardingSteps[0], saved: draftOf(brand) });
  }

  return (
    <Shell brand steps={useStepNames(es ? 1 : 0)} step={0} isDone={() => false} canOpen={(i) => i === 0} onOpen={() => {}}
      exit={{ href: "/login", label: es ? "Mi cuenta" : "My account" }} onSwitchRole={memberOf.length ? undefined : onSwitchToCreator}>
      <div className={styles.stageInner}>
        <Heading index={0} focus={false} title={es ? "Empecemos con tu marca." : "Let's start with your brand."}
          text={es ? "La cuenta queda a tu nombre. Lo demás lo puedes cambiar después." : "You will be its owner. You can change the rest later."} />
        {memberOf.length > 0 && (
          <p className="rounded-md bg-action-tint px-3 py-2 text-sm">
            {es ? `Ya formas parte de ${memberOf.join(", ")}. Crea otra marca solo si es tuya. ` : `You already belong to ${memberOf.join(", ")}. Create another brand only if it is yours. `}
            <Link href="/app/brand" className="font-semibold underline">{es ? "Ir a Brand Hub" : "Go to Brand Hub"}</Link>
          </p>
        )}
        <form ref={element} onSubmit={submit} noValidate>
          <fieldset disabled={busy} className="grid min-w-0 gap-5">
            <legend className="sr-only">{es ? "Tu marca" : "Your brand"}</legend>
            <NewBrandFields form={form} errors={errors}
              update={(changes) => {
                setForm((current) => ({ ...current, ...changes }));
                if (Object.keys(errors).length) setErrors({});
              }} />
            <FormError of={errors.form} />
            <footer className={styles.actions}><span /><Submit busy={busy} label={es ? "Crear mi marca" : "Create my brand"} /></footer>
          </fieldset>
        </form>
      </div>
    </Shell>
  );
}

/** One question at a time. Each step is saved on its own, with how far the brand has got. */
function BrandSteps({ brandId, step: savedStep, saved: initial, isNew, onFinished, onBuilt }: Open & {
  isNew: boolean; onFinished: () => void; onBuilt: (campaign: FirstCampaign) => void;
}) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [reached, setReached] = useState(() => reachedIndex(savedStep));
  const [{ index, back, moved }, setPlace] = useState(() => ({ index: resumeIndex(savedStep, initial), back: false, moved: isNew }));
  const [attempts, setAttempts] = useState(0); // in this step
  const [refused, setRefused] = useState<Errors>({}); // by the API, until something changes
  const [changes, setChanges] = useState<Changes>({}); // to the proposal
  const [busy, setBusy] = useState(false);
  const stage = useRef<HTMLElement>(null);
  const form = useRef<HTMLFormElement>(null);

  const step = steps[index];
  const unsaved = steps.filter(({ key }) => isChanged(key, draft, saved));
  const furthest = resumeIndex(onboardingSteps[reached], saved);
  // From the proposal, a step opens to change it and then goes back there.
  const editing = furthest === planIndex;
  const errors: Errors = attempts && step ? { ...refused, ...errorsOf(step.key, draft) } : {};

  useEffect(() => {
    if (attempts) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [attempts]);

  function go(next: number) {
    if (next === index) return;
    setAttempts(0);
    setRefused({});
    setPlace({ index: next, back: next < index, moved: true });
    stage.current?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function update(changes: Partial<Draft>) {
    setRefused({});
    setDraft((current) => ({ ...current, ...changes }));
  }

  /** Saves the step, unless it is skipped, and moves on. The saved place never goes back. */
  async function advance(content: Draft, skip = false) {
    if (busy) return;
    const { key } = step;
    if (!skip && Object.keys(errorsOf(key, content)).length) return setAttempts(attempts + 1);
    const next = editing ? planIndex : index + 1;
    const body = !skip && isChanged(key, content, saved) ? bodyOf(key, content) : {};
    const place = next > reached ? { onboarding_step: onboardingSteps[next] } : {};
    const brand = `/api/v1/brands/${brandId}`;
    // The answers have a route of their own, and go first: the place counts on them.
    const requests: [string, object][] = isAnswer(key) ? [[`${brand}/onboarding`, body], [brand, place]] : [[brand, { ...body, ...place }]];

    setBusy(true);
    let failure: string | undefined;
    for (const [path, values] of requests) {
      if (!Object.keys(values).length) continue;
      const { data: answer, code } = await callApi<Partial<Draft>>(path, values, "PATCH").catch(() => ({ data: undefined, code: "internal" }));
      failure = code;
      if (!answer) break;
      const stored = (current: Draft) => draftOf({ ...current, ...answer });
      setSaved(stored);
      // Only what this step sent: the others may have changes to save.
      const sent = Object.keys(body) as (keyof Draft)[];
      setDraft((current) => ({ ...current, ...Object.fromEntries(sent.map((field) => [field, stored(current)[field]])) }));
    }
    setBusy(false);

    if (failure === "onboarding_finished") return onFinished();
    if (failure) {
      setRefused(refusalOf(key, failure));
      setAttempts(attempts + 1);
      return;
    }
    // The proposal comes from these two answers, so it starts again.
    if ((key === "goal" || key === "experience") && Object.keys(body).length) setChanges({});
    setReached(Math.max(reached, next));
    go(next);
  }

  return (
    <Shell brand steps={useStepNames(lang)} step={index + 1} stageRef={stage}
      isDone={(i) => i === 0 || i - 1 < furthest}
      canOpen={(i) => !busy && i > 0 && i - 1 <= furthest}
      onOpen={(i) => go(i - 1)}
      onBack={busy || index === 0 ? undefined : () => go(index - 1)}
      exit={!(busy && !step) && {
        href: "/login", label: es ? "Mi cuenta" : "My account",
        confirm: unsaved.length ? (es ? "¿Salir sin guardar tus cambios?" : "Leave without saving your changes?") : undefined,
      }}>
      <AnimatePresence mode="wait" custom={back ? "back" : "forward"} initial={false}>
        <motion.div key={index} custom={back ? "back" : "forward"} variants={STEP_VARIANTS} initial="enter" animate="center" exit="exit" className={styles.stageInner}>
          <Heading index={index + 1} focus={moved}
            title={step ? step.title[lang] : es ? "Tu primera campaña" : "Your first campaign"}
            text={step ? step.text[lang]
              : es ? "Te la proponemos con tus respuestas. Cambia lo que quieras y verás el nuevo presupuesto." : "We propose it from your answers. Change what you like and you will see the new budget."} />
          {!step && (
            <BrandPlan brandId={brandId} saved={saved} unsaved={unsaved} changes={changes} setChanges={setChanges} busy={busy} setBusy={setBusy}
              onEdit={go} onFinished={onFinished} onBuilt={(campaign) => { window.scrollTo({ top: 0, behavior: "instant" }); onBuilt(campaign); }} />
          )}
          {step && (
            <form ref={form} onSubmit={(event) => { event.preventDefault(); advance(draft); }} noValidate>
              <fieldset disabled={busy} className="grid min-w-0 gap-5">
                <legend className="sr-only">{step.name[lang]}</legend>
                <BrandFields step={step.key} draft={draft} errors={errors} update={update}
                  onPick={(changes) => { update(changes); advance({ ...draft, ...changes }); }} />
                <FormError of={errors.form} />
                <footer className={styles.actions}>
                  {step.optional && !editing
                    ? <button type="button" onClick={() => advance(draft, true)} className={styles.subtleTextBtn}>{es ? "Hacerlo después" : "Do it later"}</button>
                    : <span />}
                  {(!(step.key === "goal" || step.key === "experience") || draft[step.key]) && <Submit busy={busy} label={es ? "Guardar y continuar" : "Save and continue"} />}
                </footer>
              </fieldset>
            </form>
          )}
        </motion.div>
      </AnimatePresence>
    </Shell>
  );
}
