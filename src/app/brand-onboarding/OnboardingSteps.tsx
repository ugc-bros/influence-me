"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft } from "lucide-react";
import { AccountLink } from "@/components/AccountLink";
import { StepBar } from "@/components/StepBar";
import motion from "@/components/steps.module.css";
import { callApi } from "@/lib/api-client";
import { onboardingSteps } from "@/lib/brand-input";
import {
  bodyOf,
  draftOf,
  errorsOf,
  isAnswer,
  isChanged,
  planIndex,
  reachedIndex,
  refusalOf,
  resumeIndex,
  stepNames,
  steps,
  type Draft,
  type Errors,
} from "@/lib/brand-onboarding";
import { StepFields } from "./StepFields";
import { Summary } from "./Summary";

type Props = { brandId: string; step: string; saved: Draft; onFinished: () => void };

/** One question at a time. Each step is saved on its own, with how far the brand has got. */
export function OnboardingSteps({ brandId, step: savedStep, saved: initial, onFinished }: Props) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [reached, setReached] = useState(() => reachedIndex(savedStep));
  const [{ index, back }, setPlace] = useState(() => ({
    index: resumeIndex(savedStep, initial),
    back: false,
  }));
  const [attempts, setAttempts] = useState(0); // in this step
  const [refused, setRefused] = useState<Errors>({}); // by the API, until something changes
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const moved = useRef(false);

  const step = steps[index];
  const unsaved = steps.filter(({ key }) => isChanged(key, draft, saved));
  // From the summary, a step opens to change it and then goes back there.
  const editing = resumeIndex(onboardingSteps[reached], saved) === planIndex;

  useEffect(() => {
    if (moved.current) heading.current?.focus({ preventScroll: true });
  }, [index]);

  useEffect(() => {
    if (!attempts) return;
    const invalid = "[aria-invalid=true], [data-invalid] input";
    const place = form.current?.querySelector<HTMLElement>(invalid);
    (place ?? form.current?.querySelector<HTMLElement>("[type=submit]"))?.focus();
  }, [attempts]);

  function go(next: number) {
    moved.current = true;
    setAttempts(0);
    setRefused({});
    setPlace({ index: next, back: next < index });
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  /** Saves the step, unless it is skipped, and moves on. The saved place never goes back. */
  async function advance(skip: boolean) {
    if (busy) return;
    const { key } = step;
    const next = editing ? planIndex : index + 1;
    const body = !skip && isChanged(key, draft, saved) ? bodyOf(key, draft) : {};
    const place = next > reached ? { onboarding_step: onboardingSteps[next] } : {};
    const brand = `/api/v1/brands/${brandId}`;
    // The answers have a route of their own, and go first: the place counts on them.
    const requests: [string, object][] = isAnswer(key)
      ? [
          [`${brand}/onboarding`, body],
          [brand, place],
        ]
      : [[brand, { ...body, ...place }]];

    setBusy(true);
    let failure: string | undefined;
    for (const [path, content] of requests) {
      if (!Object.keys(content).length) continue;
      const result = await callApi<Partial<Draft>>(path, content, "PATCH").catch(() => ({
        data: undefined,
        code: "internal",
      }));
      failure = result.code;
      if (!result.data) break;
      const answer = result.data;
      const stored = (current: Draft) => draftOf({ ...current, ...answer });
      setSaved(stored);
      // Only what this step sent: the others may have changes to save.
      const sent = Object.keys(body) as (keyof Draft)[];
      setDraft((current) => ({
        ...current,
        ...Object.fromEntries(sent.map((field) => [field, stored(current)[field]])),
      }));
    }
    setBusy(false);

    if (failure === "onboarding_finished") return onFinished();
    if (failure) {
      setRefused(refusalOf(key, failure));
      setAttempts(attempts + 1);
      return;
    }
    setReached(Math.max(reached, next));
    go(next);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (Object.keys(errorsOf(step.key, draft)).length) return setAttempts(attempts + 1);
    advance(false);
  }

  const errors: Errors = attempts && step ? { ...refused, ...errorsOf(step.key, draft) } : {};
  return (
    <div className="mx-auto max-w-xl px-4 pb-28 pt-6 sm:px-6 lg:pt-14">
      <AccountLink unsaved={unsaved.length > 0} />
      <StepBar names={stepNames} index={index} />
      <div key={index} className={`pt-8 lg:pt-12 ${back ? motion.fromLeft : motion.fromRight}`}>
        {!step && <Summary {...{ heading, saved, unsaved }} onEdit={go} />}
        {step && (
          <form ref={form} onSubmit={submit} noValidate>
            <h1
              ref={heading}
              tabIndex={-1}
              className="text-3xl font-extrabold tracking-tight outline-none sm:text-4xl"
            >
              {step.title}
            </h1>
            <p className="mt-3 text-ink-muted">{step.text}</p>
            <fieldset disabled={busy} className="min-w-0">
              <div className="mt-8 space-y-6">
                <StepFields
                  step={step}
                  draft={draft}
                  errors={errors}
                  update={(changes) => {
                    setRefused({});
                    setDraft((current) => ({ ...current, ...changes }));
                  }}
                />
              </div>
              {errors.form && (
                <p role="alert" className="mt-6 rounded-md bg-error-bg px-3 py-2 text-sm text-error">
                  {errors.form}
                </p>
              )}
              <div className="mt-10 flex flex-wrap items-center gap-3">
                <button type="submit" className="btn btn-accent px-7">
                  {busy ? "Saving..." : editing ? "Save" : "Continue"}
                </button>
                {step.optional && !editing && (
                  <button
                    type="button"
                    onClick={() => advance(true)}
                    className="btn px-3 text-ink-muted hover:text-ink"
                  >
                    Skip
                  </button>
                )}
                {(index > 0 || editing) && (
                  <button
                    type="button"
                    onClick={() => go(editing ? planIndex : index - 1)}
                    className="btn ml-auto px-3 text-ink-muted hover:text-ink"
                  >
                    <ArrowLeft className="size-4" aria-hidden="true" />
                    Back
                  </button>
                )}
              </div>
            </fieldset>
          </form>
        )}
      </div>
    </div>
  );
}
