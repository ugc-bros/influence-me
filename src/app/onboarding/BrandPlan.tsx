"use client";

import { useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import type { Loaded } from "@/components/BrandPage";
import { ButtonAccentIcon, OnsetButton, OnsetButtonLink, SegmentedControl } from "@/components/ui";
import { callApi } from "@/lib/api-client";
import {
  addOnName, kinds, levels, pesos, planQuery, planRefusalOf, slotsOf, steps, type Changes, type Draft, type FirstCampaign, type Proposal,
} from "@/lib/brand-onboarding";
import type { Text } from "@/lib/creator-onboarding";
import { useLocale } from "@/lib/i18n";
import { BrandSummary } from "./BrandSummary";
import { Chips, TextField } from "./CreatorFields";
import { Loading, Title } from "./CreatorParts";
import styles from "./CreatorOnboarding.module.css";

const card = "rounded-[26px] border-[1.5px] border-[#e5eaf6] bg-white p-5 shadow-[0_24px_56px_-30px_rgba(23,28,55,0.16)] sm:p-6";
const keysOf = <Key extends string>(names: Record<Key, unknown>) => Object.keys(names) as Key[];

export const FormError = ({ of }: { of?: Text }) => {
  const es = useLocale()[0] === "es";
  return of ? <p role="alert" className="rounded-md bg-error-bg px-3 py-2 text-sm text-error">{of[es ? 1 : 0]}</p> : null;
};

type Props = {
  brandId: string;
  saved: Draft;
  unsaved: typeof steps;
  changes: Changes;
  setChanges: Dispatch<SetStateAction<Changes>>;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onEdit: (index: number) => void;
  onFinished: () => void;
  onBuilt: (campaign: FirstCampaign) => void;
};

/** The `plan` and `build` steps: the proposed campaign, what the brand changes in it and creating its draft. */
export function BrandPlan({ brandId, saved, unsaved, changes, setChanges, busy, setBusy, onEdit, onFinished, onBuilt }: Props) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const [typedSlots, setTypedSlots] = useState<string | null>(null); // while they write
  const [slotsChecked, setSlotsChecked] = useState(false);
  const [refused, setRefused] = useState<Text>();
  const slotsInput = useRef<HTMLInputElement>(null);
  const path = `/api/v1/brands/${brandId}/onboarding`;
  const query = planQuery(changes);

  const { data, isFetching, refetch } = useQuery({
    queryKey: ["onboarding-plan", brandId, query],
    queryFn: async ({ signal }): Promise<Loaded<Proposal>> => {
      // Someone writing a number, or choosing several things, asks once.
      if (query) await new Promise((resolve) => setTimeout(resolve, 250));
      signal.throwIfAborted();
      return callApi<Proposal>(`${path}/plan?${query}`).catch(() => ({ code: "internal" }));
    },
    placeholderData: keepPreviousData,
    staleTime: 0,
    gcTime: 0,
  });
  const proposal = data?.data;
  const code = data?.code;

  useEffect(() => {
    if (code === "onboarding_finished") onFinished();
  }, [code, onFinished]);

  const summary = <BrandSummary saved={saved} unsaved={unsaved} onEdit={onEdit} />;

  if (!proposal) {
    const explained = !isFetching && (code === "rate_card_not_published" || code === "onboarding_incomplete");
    return (
      <div className={styles.kitStage}>
        {explained ? (
          <>
            <FormError of={planRefusalOf(code)} />
            {summary}
            <footer className={styles.actions}>
              <OnsetButtonLink href="/app/brand" variant="secondary" size="lg">{es ? "Ir a Brand Hub" : "Go to Brand Hub"}</OnsetButtonLink>
              <OnsetButton type="button" size="lg" onClick={() => refetch()}>{es ? "Intentar de nuevo" : "Try again"}</OnsetButton>
            </footer>
          </>
        ) : (
          <Loading code={isFetching ? undefined : code} what={["your proposal", "tu propuesta"]}
            // An add-on that lost its price would fail again.
            onRetry={() => { if (code === "invalid_add_on_keys") setChanges({}); else refetch(); }} />
        )}
      </div>
    );
  }

  // The choices show at once; the budget waits for the API.
  const { kind, slots, min_level, add_on_keys } = { ...proposal, ...changes };
  const { budget } = proposal;
  const slotsText = typedSlots ?? String(slots);
  const validSlots = slotsOf(slotsText) !== undefined;

  function change(next: Changes) {
    setRefused(undefined);
    setChanges((current) => ({ ...current, ...next }));
  }

  async function build() {
    if (busy || isFetching) return;
    if (!validSlots) {
      setSlotsChecked(true);
      slotsInput.current?.focus();
      return;
    }
    const names = unsaved.map(({ name }) => name[lang]).join(", ");
    if (names && !window.confirm(es
      ? `Tienes cambios sin guardar en: ${names}. Si creas la campaña ahora, se perderán. ¿Quieres continuar?`
      : `You have unsaved changes in: ${names}. If you create the campaign now, you will lose them. Do you want to continue?`)) return;

    setRefused(undefined);
    setBusy(true);
    const result = await callApi<FirstCampaign>(`${path}/build`, { kind, slots, min_level, add_on_keys })
      .catch(() => ({ data: undefined, code: "internal" }));
    setBusy(false);
    if (result.data) return onBuilt(result.data);
    if (result.code === "onboarding_finished") return onFinished();
    if (result.code === "invalid_add_on_keys") {
      setChanges({});
      refetch();
    }
    setRefused(planRefusalOf(result.code));
  }

  const lines: [Text, number][] = [
    [["Pay for creators", "Pago a creadores"], budget.base_pay_cents],
    [["Add-ons", "Servicios adicionales"], budget.add_ons_cents],
    [["Fixed fee", "Cargo fijo"], budget.fixed_fee_cents],
    [["Onset fee", "Comisión de Onset"], budget.brand_fee_cents],
    [["Payment processing", "Procesamiento de pagos"], budget.processing_fee_cents],
  ];

  return (
    <div className={styles.kitStage}>
      <fieldset disabled={busy} className="grid min-w-0 gap-5">
        <legend className="sr-only">{es ? "Tu campaña" : "Your campaign"}</legend>
        <Choice label={es ? "Tipo de campaña" : "Kind of campaign"} hint={kinds[kind].text[lang]}>
          <SegmentedControl fullWidth label={es ? "Tipo de campaña" : "Kind of campaign"} value={kind}
            options={keysOf(kinds).map((value) => ({ value, label: kinds[value].name[lang] }))} onChange={(next) => change({ kind: next })} />
        </Choice>
        <div className={styles.fieldGrid}>
          <TextField ref={slotsInput} required type="number" inputMode="numeric" min={1} max={100} step={1}
            label={es ? "Cuántos creadores buscas" : "How many creators you want"} hint={es ? "De 1 a 100." : "From 1 to 100."}
            error={slotsChecked && !validSlots ? ["Write a whole number from 1 to 100.", "Escribe un número entero del 1 al 100."] : undefined}
            value={slotsText}
            onValue={(text) => {
              setTypedSlots(text);
              setSlotsChecked(false);
              const next = slotsOf(text);
              if (next !== undefined) change({ slots: next });
            }}
            onBlur={() => { if (validSlots) setTypedSlots(null); else setSlotsChecked(true); }} />
          <Choice label={es ? "Nivel mínimo" : "Minimum level"} hint={es ? "Un nivel más alto tiene una tarifa mayor." : "A higher level has a higher rate."}>
            <SegmentedControl fullWidth label={es ? "Nivel mínimo" : "Minimum level"} value={min_level}
              options={keysOf(levels).map((value) => ({ value, label: levels[value] }))} onChange={(next) => change({ min_level: next })} />
          </Choice>
        </div>
        {proposal.available_add_ons.length > 0 && (
          <Choice label={es ? "Servicios adicionales" : "Add-ons"}
            hint={es ? "Opcionales. Cada uno suma un porcentaje al pago de cada creador." : "Optional. Each one adds a percentage to the pay of each creator."}>
            <Chips label={es ? "Servicios adicionales" : "Add-ons"} chosen={add_on_keys} onChange={(next) => change({ add_on_keys: next })}
              options={proposal.available_add_ons.map(({ key, rate }) => [key, `${addOnName(key, lang)} +${Number((rate * 100).toFixed(2))}%`])} />
          </Choice>
        )}
      </fieldset>

      <section aria-label={es ? "Presupuesto estimado" : "Estimated budget"} className={card}>
        <h2 className="font-semibold">{es ? "Presupuesto estimado" : "Estimated budget"}</h2>
        <p className="mt-0.5 text-sm text-ink-muted">
          {proposal.kind === "canvas"
            ? es ? "Por un mes de cada creador. En pesos mexicanos, sin IVA." : "For one month of each creator. In Mexican pesos, without VAT."
            : es ? "Por un video de cada creador. En pesos mexicanos, sin IVA." : "For one video from each creator. In Mexican pesos, without VAT."}
        </p>
        <dl className={`mt-3 divide-y divide-line transition-opacity ${isFetching ? "opacity-50" : ""}`}>
          {lines.filter(([, cents]) => cents > 0).map(([name, cents]) => (
            <div key={name[0]} className="flex justify-between gap-4 py-2 text-sm">
              <dt className="text-ink-muted">{name[lang]}</dt><dd className="tabular-nums">{pesos(cents, lang)}</dd>
            </div>
          ))}
        </dl>
        {/* A screen reader hears only the new total, once it arrives. */}
        <p role="status" aria-busy={isFetching} className="mt-2 flex flex-wrap justify-between gap-x-4 border-t border-line pt-3 text-lg font-bold">
          <span>{es ? "Total estimado" : "Estimated total"}</span>{" "}
          <span className={`tabular-nums transition-opacity ${isFetching ? "opacity-50" : ""}`}>{pesos(budget.total_cents, lang)}</span>
        </p>
        <p className="mt-2 text-sm text-ink-muted">
          {es ? "Es una estimación. El costo final depende de los creadores que contrates." : "This is an estimate. The final cost depends on the creators you hire."}
        </p>
      </section>

      <div inert={busy}>{summary}</div>
      <FormError of={refused} />
      <p role="status" className="text-sm text-ink-muted">
        {busy
          ? es ? "Estamos escribiendo el título y el brief. Puede tardar unos 20 segundos." : "We are writing the title and the brief. It can take about 20 seconds."
          : es ? "No se cobra nada. Después de crear el borrador ya no podrás cambiar tus respuestas." : "Nothing is charged. Once you create the draft, you can no longer change your answers."}
      </p>
      <footer className={styles.actions}>
        <span />
        {/* Not `disabled`: it would lose the focus while it waits. */}
        <OnsetButton type="button" size="lg" aria-disabled={busy || isFetching} onClick={build}>
          <span>{busy ? (es ? "Creando tu campaña..." : "Creating your campaign...") : es ? "Crear borrador" : "Create draft"}</span>
          <ButtonAccentIcon><ArrowRight size={17} /></ButtonAccentIcon>
        </OnsetButton>
      </footer>
    </div>
  );
}

/** A group of buttons has its own label, so this one is only seen. */
function Choice({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div className={`${styles.field} content-start`}>
      <div className={styles.fieldHead}>
        <p aria-hidden="true" className="text-[0.94rem] font-semibold">{label}</p>
        <small>{hint}</small>
      </div>
      {children}
    </div>
  );
}

/** What `build` created. No other route reads it yet, so it shows only once. */
export function DraftCampaign({ campaign }: { campaign: FirstCampaign }) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const { kind, slots, min_level, add_on_keys, title, brief, offered_amount_cents } = campaign;
  const rate = pesos(offered_amount_cents, lang);
  const facts: [string, string][] = [
    [es ? "Tipo de campaña" : "Kind of campaign", kinds[kind].name[lang]],
    [es ? "Creadores que buscas" : "Creators you want", String(slots)],
    [es ? "Nivel mínimo" : "Minimum level", levels[min_level]],
    [es ? "Tarifa por creador" : "Rate per creator", kind === "canvas" ? `${rate} ${es ? "al mes" : "a month"}` : `${rate} ${es ? "por video" : "per video"}`],
    [es ? "Servicios adicionales" : "Add-ons", add_on_keys.map((key) => addOnName(key, lang)).join(", ") || (es ? "Ninguno" : "None")],
  ];
  return (
    <div className={styles.stageInner}>
      <header className={styles.heading}>
        <Title focus>{es ? "Tu campaña está en borrador" : "Your campaign is a draft"}</Title>
        <p>{es ? "Tu marca ya está configurada y guardamos tu primera campaña." : "Your brand is set up and we saved your first campaign."}</p>
      </header>
      <p className="rounded-md bg-action-tint px-3 py-2 text-sm">
        {es ? "Para publicarla falta registrar una tarjeta. Mientras tanto, los creadores no la ven."
          : "To publish it, you still need to add a card. Until then, creators cannot see it."}
      </p>
      <article aria-labelledby="draft-title" className={card}>
        <span className="inline-block rounded-full border border-line px-2.5 py-0.5 text-xs font-semibold">{es ? "Borrador" : "Draft"}</span>
        {/* The brief is always written in Spanish. */}
        <h2 id="draft-title" lang="es" className="mt-2 break-words text-xl font-bold">{title}</h2>
        <p lang="es" className="mt-2 whitespace-pre-line break-words">{brief}</p>
        <dl className="mt-4 divide-y divide-line border-t border-line">
          {facts.map(([name, value]) => (
            <div key={name} className="flex justify-between gap-4 py-2 text-sm">
              <dt className="text-ink-muted">{name}</dt><dd className="text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </article>
      <p className="text-sm text-ink-muted">
        {es ? "Tu borrador todavía no aparece en Brand Hub. Si quieres conservar el brief, cópialo antes de salir."
          : "Your draft does not appear in Brand Hub yet. If you want to keep the brief, copy it before you leave."}
      </p>
      <footer className={styles.actions}>
        <span />
        <OnsetButtonLink href="/app/brand" size="lg">
          <span>{es ? "Ir a Brand Hub" : "Go to Brand Hub"}</span>
          <ButtonAccentIcon><ArrowRight size={17} /></ButtonAccentIcon>
        </OnsetButtonLink>
      </footer>
    </div>
  );
}
