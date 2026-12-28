"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Chips, Field, Problem, TextField } from "@/app/onboarding/CreatorFields";
import { Loading } from "@/app/onboarding/CreatorParts";
import { languages, nicheOptions, states } from "@/app/onboarding/creator-options";
import type { Loaded } from "@/components/BrandPage";
import { SegmentedControl } from "@/components/ui";
import { callApi } from "@/lib/api-client";
import { addOnName, kinds, levels, pesos } from "@/lib/brand-onboarding";
import {
  bodyOf, emptyForm, errorsOf, formOf, refusalOf, visibilities, withTerms,
  type Campaign, type CampaignErrors, type CampaignForm,
} from "@/lib/campaign-form";
import { offeredRange, reachesMinimum } from "@/lib/campaign-input";
import type { CatalogItem } from "@/lib/catalog";
import type { Text } from "@/lib/creator-onboarding";
import type { RateCard } from "@/lib/first-campaign";
import { useLocale } from "@/lib/i18n";
import { useBrands } from "./BrandProfileCard";
import { PageHeader } from "./bits";
import { marketplace } from "./MarketCampaigns";
import { StatusText, useWorkspace } from "./MarketWorkspace";
import hub from "./hub.module.css";
import styles from "./market.module.css";

type Options = { card: RateCard; niches: CatalogItem[] };

const keysOf = <Key extends string>(names: Record<Key, unknown>) => Object.keys(names) as Key[];
const devices: Record<string, string> = { ios: "iPhone", android: "Android" };
const list = ["market-campaigns"];
const failed = () => ({ data: undefined, code: "internal" });

function useOptions(enabled: boolean) {
  return useQuery({
    queryKey: ["campaign-options"],
    queryFn: async (): Promise<Loaded<Options>> => {
      const [card, catalog] = await Promise.all([
        callApi<RateCard>("/api/v1/rate-cards/current").catch(failed),
        callApi<{ niches: CatalogItem[] }>("/api/v1/niches").catch(failed),
      ]);
      if (!card.data) return { code: card.code };
      if (!catalog.data) return { code: catalog.code };
      return { data: { card: card.data, niches: catalog.data.niches } };
    },
    enabled,
    // Read again on each visit, but never while someone is writing.
    staleTime: Infinity,
    gcTime: 0,
  });
}

/** A block of the page: its name on the left and its content on the right. */
function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return <section className={styles.section}><header><h2>{title}</h2>{hint && <p>{hint}</p>}</header><div>{children}</div></section>;
}

export function NewMarketCampaign() {
  const { account, setUnsaved } = useWorkspace();
  const queryClient = useQueryClient();
  const es = useLocale()[0] === "es";
  const router = useRouter();
  const { brand, loaded, code, onRetry } = useBrands(account);
  const options = useOptions(brand !== undefined);

  async function create(body: object): Promise<CampaignErrors | undefined> {
    const result = await callApi<Campaign>(`/api/v1/brands/${brand!.id}/campaigns`, body).catch(failed);
    if (result.data) {
      toast.success(es ? "Borrador guardado" : "Draft saved");
      queryClient.invalidateQueries({ queryKey: list });
      router.replace(`${marketplace}/${result.data.id}`);
      return;
    }
    // It may have been created even if the answer never arrived.
    return result.code === "internal"
      ? { form: ["We could not confirm that the draft was saved. Check your campaigns before you try again.", "No pudimos confirmar que se guardó el borrador. Revisa tus campañas antes de intentar de nuevo."] }
      : refusalOf(result.code);
  }

  return (
    <>
      <PageHeader title={es ? "Nueva campaña" : "New campaign"} meta={brand && [brand.name]} />
      {!brand && !loaded && <Loading code={code} what={["your brand", "tu marca"]} onRetry={onRetry} />}
      {!brand && loaded && (
        <div className={hub.empty}>
          <strong>{es ? "Esta cuenta todavía no tiene una marca" : "This account does not have a brand yet"}</strong>
          <Link href="/onboarding?role=brand" className={hub.primaryBtn}>{es ? "Crear tu marca" : "Create your brand"}</Link>
        </div>
      )}
      {brand && !options.data?.data && <OptionsLoading {...options} />}
      {brand && options.data?.data && (
        <CampaignEditor options={options.data.data} initial={emptyForm(options.data.data.card)} onSave={create} onChanged={setUnsaved} />
      )}
    </>
  );
}

function OptionsLoading({ data, isFetching, refetch }: ReturnType<typeof useOptions>) {
  const lang = useLocale()[0] === "es" ? 1 : 0;
  if (!isFetching && data?.code === "rate_card_not_published") return <p role="alert" className={hub.empty}>{refusalOf(data.code).form![lang]}</p>;
  return <Loading code={isFetching ? undefined : data?.code} what={["the prices", "los precios"]} onRetry={() => refetch()} />;
}

export function MarketCampaign({ id }: { id: string }) {
  return <SavedCampaign key={id} id={id} />;
}

const actions = {
  publish: {
    label: ["Publish", "Publicar"], done: ["Campaign published", "Campaña publicada"],
    ask: ["Publish this campaign? You will not be able to edit it.", "¿Publicar esta campaña? Ya no podrás editarla."],
  },
  close: {
    label: ["Close campaign", "Cerrar campaña"], done: ["Campaign closed", "Campaña cerrada"],
    ask: ["Close this campaign? It will not take new creators and you cannot reopen it.", "¿Cerrar esta campaña? No recibirá más creadores y no podrás reabrirla."],
  },
  archive: {
    label: ["Archive", "Archivar"], done: ["Campaign archived", "Campaña archivada"],
    ask: ["Archive this campaign? Applications and invitations without an answer will expire, and you cannot undo it.", "¿Archivar esta campaña? Las postulaciones e invitaciones sin respuesta vencerán y no podrás deshacerlo."],
  },
} satisfies Record<string, Record<"label" | "done" | "ask", Text>>;

function SavedCampaign({ id }: { id: string }) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const queryClient = useQueryClient();
  const queryKey = ["market-campaign", id];
  const path = `/api/v1/campaigns/${encodeURIComponent(id)}`;
  const { data, isFetching, refetch } = useQuery({
    queryKey,
    queryFn: (): Promise<Loaded<Campaign>> => callApi<Campaign>(path).catch(() => ({ code: "internal" })),
    // Read again on each visit, but never while someone is writing.
    staleTime: Infinity,
    gcTime: 0,
  });
  const campaign = data?.data;
  const draft = campaign?.status === "draft";
  const options = useOptions(campaign !== undefined);
  const { unsaved, setUnsaved } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<Text>();

  if (!campaign) {
    return data?.code === "campaign_not_found"
      ? <p role="alert" className={hub.empty}>{refusalOf(data.code).form![lang]}</p>
      : <Loading code={isFetching ? undefined : data?.code} what={["your campaign", "tu campaña"]} onRetry={() => refetch()} />;
  }

  const refreshList = () => queryClient.invalidateQueries({ queryKey: list });
  function show(saved: Campaign) {
    queryClient.setQueryData<Loaded<Campaign>>(queryKey, { data: saved });
    refreshList();
  }

  async function save(body: object): Promise<CampaignErrors | undefined> {
    setRefused(undefined);
    const result = await callApi<Campaign>(path, body, "PATCH").catch(failed);
    if (!result.data) {
      if (result.code === "campaign_not_draft") {
        setRefused(refusalOf(result.code).form);
        await refetch();
        refreshList();
        return {};
      }
      return refusalOf(result.code);
    }
    show(result.data);
    toast.success(es ? "Cambios guardados" : "Changes saved");
  }

  async function change(action: keyof typeof actions) {
    if (busy || !window.confirm(actions[action].ask[lang])) return;
    setBusy(true);
    setRefused(undefined);
    const result = await callApi<Campaign>(`${path}/${action}`, undefined, "POST").catch(failed);
    if (result.data) {
      show(result.data);
      toast.success(actions[action].done[lang]);
    } else {
      setRefused(Object.values(refusalOf(result.code))[0]);
      // Someone else changed it, or it was saved and the answer never arrived.
      if (result.code === "internal" || result.code.startsWith("campaign_")) {
        await refetch();
        refreshList();
      }
    }
    setBusy(false);
  }

  const button = (action: keyof typeof actions, look: string, blocked = false) => (
    <button type="button" className={look} disabled={busy || blocked} onClick={() => change(action)}>{actions[action].label[lang]}</button>
  );
  const { status } = campaign;

  return (
    <>
      <PageHeader title={campaign.title} meta={[<StatusText key="status" status={status} />]}
        actions={
          <>
            {(status === "draft" || status === "closed") && button("archive", hub.quietBtn)}
            {status === "published" && button("close", hub.quietBtn)}
            {status === "draft" && button("publish", hub.blueBtn, unsaved)}
          </>
        } />
      <div role="status">
        {draft && unsaved && <p className={`${hub.muted} mt-3`}>{es ? "Guarda los cambios antes de publicar." : "Save your changes before you publish."}</p>}
      </div>
      {refused && <div className="mt-3"><Problem of={refused} /></div>}
      {!draft && <CampaignFacts campaign={campaign} niches={options.data?.data?.niches ?? []} />}
      {draft && !options.data?.data && <OptionsLoading {...options} />}
      {draft && options.data?.data && (
        <CampaignEditor key={campaign.updated_at} options={options.data.data} initial={formOf(campaign, options.data.data.niches)}
          blocked={busy} onSave={save} onChanged={setUnsaved} />
      )}
    </>
  );
}

function CampaignFacts({ campaign, niches }: { campaign: Campaign; niches: CatalogItem[] }) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const { kind, half_time, slots, min_level, offered_amount_cents, brand_bonus_cents, add_on_keys, requirements } = campaign;
  const asked = [
    ...nicheOptions(niches, es).filter(([key]) => requirements.niche_ids?.includes(key)).map(([, name]) => name),
    ...(requirements.languages ?? []).map((key) => languages[key][lang]),
    ...(requirements.devices ?? []).map((key) => devices[key]),
    ...(requirements.states ?? []).map((key) => states[key]),
  ];
  const none = es ? "Ninguno" : "None";
  const main: [string, string][] = [
    [es ? "Creadores que buscas" : "Creators you want", String(slots)],
    [es ? "Tarifa por creador" : "Rate per creator", pesos(offered_amount_cents, lang)],
    [es ? "Tipo de campaña" : "Kind of campaign", kinds[kind].name[lang] + (half_time ? (es ? " · medio tiempo" : " · half time") : "")],
    [es ? "Quién puede entrar" : "Who can join", visibilities[campaign.visibility][lang]],
  ];
  const more: [string, string][] = [
    [es ? "Nivel mínimo" : "Minimum level", levels[min_level]],
    [es ? "Bono por creador" : "Bonus per creator", pesos(brand_bonus_cents, lang)],
    [es ? "Servicios adicionales" : "Add-ons", add_on_keys.map((key) => addOnName(key, lang)).join(", ") || none],
    [es ? "Requisitos" : "Requirements", asked.join(", ") || none],
  ];
  const facts = (items: [string, string][]) => (
    <dl className={styles.facts}>{items.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
  );
  return (
    <>
      <div className="mt-6">{facts(main)}</div>
      {campaign.status === "published" && (
        <Section title={es ? "Creadores" : "Creators"}>
          <p className={hub.muted}>
            {es ? "Los creadores todavía no pueden postularse: esa parte de Onset aún no está lista." : "Creators cannot apply yet: that part of Onset is not ready."}
          </p>
        </Section>
      )}
      <Section title="Brief"><p className={styles.brief}>{campaign.brief}</p></Section>
      <Section title={es ? "Condiciones" : "Terms"}>{facts(more)}</Section>
    </>
  );
}

/** Creates or edits a draft. `onSave` answers with what the API refused. */
function CampaignEditor({ options: { card, niches }, initial, blocked = false, onSave, onChanged }: {
  options: Options;
  initial: CampaignForm;
  blocked?: boolean;
  onSave: (body: object) => Promise<CampaignErrors | undefined>;
  onChanged?: (changed: boolean) => void;
}) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const [start] = useState(initial);
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<CampaignErrors>({});
  const [attempts, setAttempts] = useState(0);
  const [busy, setBusy] = useState(false);
  const element = useRef<HTMLFormElement>(null);
  const changed = JSON.stringify(form) !== JSON.stringify(start);

  useEffect(() => {
    onChanged?.(changed);
    return () => onChanged?.(false);
  }, [changed, onChanged]);
  useEffect(() => {
    if (attempts) element.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [attempts]);

  function refuse(found: CampaignErrors) {
    setErrors(found);
    setAttempts(attempts + 1);
  }
  function edit(next: CampaignForm) {
    setForm(next);
    setErrors({});
  }
  const set = (changes: Partial<CampaignForm>) => edit({ ...form, ...changes });
  const setTerms = (terms: Partial<CampaignForm>) => edit(withTerms(form, card, terms));
  const require = (changes: Partial<CampaignForm["requirements"]>) => set({ requirements: { ...form.requirements, ...changes } });

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || blocked) return;
    const invalid = errorsOf(form, card);
    if (Object.keys(invalid).length) return refuse(invalid);
    setBusy(true);
    const refused = await onSave(bodyOf(form, card));
    setBusy(false);
    if (refused) refuse(refused);
  }

  const range = offeredRange(card, form);
  const body = bodyOf(form, card);
  const belowMinimum = body.slots > 0 && body.offered_amount_cents > 0 && !reachesMinimum(card, body);
  const { requirements } = form;
  // One that lost its price still shows, to remove it.
  const addOns = [...new Set([...card.add_ons.map(({ key }) => key), ...form.add_on_keys])].map((key): [string, string] => {
    const rate = card.add_ons.find((addOn) => addOn.key === key)?.rate;
    return [key, addOnName(key, lang) + (rate === undefined ? "" : ` +${Number((rate * 100).toFixed(2))}%`)];
  });

  return (
    <form ref={element} onSubmit={submit} noValidate>
      <fieldset disabled={busy || blocked} >
        <Section title="Brief" hint={es ? "Lo que el creador lee antes de grabar." : "What the creator reads before filming."}>
          <TextField required label={es ? "Título" : "Title"} error={errors.title} value={form.title} onValue={(title) => set({ title })} />
          <Field required label="Brief" hint={es ? "Qué ofreces, a quién le hablas y qué mostrar." : "What you offer, who you speak to and what to show."} error={errors.brief}>
            {(field) => (
              <span className={hub.field}>
                <textarea {...field} aria-required rows={9} value={form.brief} onChange={({ target }) => set({ brief: target.value })} />
              </span>
            )}
          </Field>
        </Section>
        <Section title={es ? "Condiciones" : "Terms"} hint={es ? "Quién entra y cuánto pagas." : "Who joins and what you pay."}>
          <Group label={es ? "Tipo de campaña" : "Kind of campaign"} hint={kinds[form.kind].text[lang]}>
            <SegmentedControl fullWidth label={es ? "Tipo de campaña" : "Kind of campaign"} value={form.kind}
              options={keysOf(kinds).map((value) => ({ value, label: kinds[value].name[lang] }))} onChange={(kind) => setTerms({ kind })} />
          </Group>
          <Group label={es ? "Nivel mínimo" : "Minimum level"}>
            <SegmentedControl fullWidth label={es ? "Nivel mínimo" : "Minimum level"} value={form.min_level}
              options={keysOf(levels).map((value) => ({ value, label: levels[value] }))} onChange={(min_level) => setTerms({ min_level })} />
          </Group>
          {(form.half_time || offeredRange(card, { ...form, half_time: true })) && (
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={form.half_time} onChange={({ target }) => setTerms({ half_time: target.checked })} />
              {es ? "Medio tiempo: 15 videos al mes en vez de 30" : "Half time: 15 videos a month instead of 30"}
            </label>
          )}
          <Problem of={errors.half_time} />
          <TextField required type="number" inputMode="numeric" min={1} max={100} label={es ? "Cuántos creadores buscas" : "How many creators you want"}
            error={errors.slots} value={form.slots} onValue={(slots) => set({ slots })} />
          <TextField required inputMode="decimal" readOnly={form.half_time}
            label={form.kind === "canvas" ? (es ? "Tarifa al mes, en MXN" : "Rate per month, in MXN") : es ? "Tarifa por video, en MXN" : "Rate per video, in MXN"}
            hint={!range ? undefined : range.min === range.standard
              ? es ? "Es fija." : "It is fixed."
              : es ? `De ${pesos(range.min, 1)} a ${pesos(range.standard, 1)}.` : `From ${pesos(range.min, 0)} to ${pesos(range.standard, 0)}.`}
            error={errors.offered_amount_cents} value={form.half_time && range ? String(range.standard / 100) : form.rate} onValue={(rate) => set({ rate })} />
          <TextField inputMode="decimal" label={es ? "Bono por creador, en MXN" : "Bonus per creator, in MXN"}
            hint={es ? "Opcional. Se suma al precio de cada creador." : "Optional. Added to the price of each creator."}
            error={errors.brand_bonus_cents} value={form.bonus} onValue={(bonus) => set({ bonus })} />
          <Group label={es ? "Quién puede entrar" : "Who can join"}>
            <SegmentedControl fullWidth label={es ? "Quién puede entrar" : "Who can join"} value={form.visibility}
              options={keysOf(visibilities).map((value) => ({ value, label: visibilities[value][lang] }))} onChange={(visibility) => set({ visibility })} />
          </Group>
          <div role="status" className="empty:hidden">
            {belowMinimum && (
              <p className={hub.muted}>
                {es ? "Puedes guardarla, pero no llega al mínimo de Canvas para publicarse. Sube la tarifa o busca más creadores."
                  : "You can save it, but it does not reach the Canvas minimum to be published. Raise the rate or look for more creators."}
              </p>
            )}
          </div>
        </Section>
        <Section title="Extras" hint={es ? "Todo es opcional." : "All optional."}>
          <Group label={es ? "Servicios adicionales" : "Add-ons"} hint={es ? "Opcionales. Suman un porcentaje al pago." : "Optional. Each adds a percentage to the pay."} error={errors.add_on_keys}>
            <Chips label={es ? "Servicios adicionales" : "Add-ons"} options={addOns} chosen={form.add_on_keys} onChange={(add_on_keys) => set({ add_on_keys })} />
          </Group>
          <details open={errors.requirements && true}>
            <summary className="cursor-pointer font-semibold">
              {es ? "Requisitos de los creadores" : "Creator requirements"} <span className={hub.hint}>{es ? "Opcionales" : "Optional"}</span>
            </summary>
            <div className="mt-4 grid gap-4">
              <Problem of={errors.requirements} />
              <Group label={es ? "Nichos" : "Niches"}>
                <Chips label={es ? "Nichos" : "Niches"} options={nicheOptions(niches, es)} chosen={requirements.niche_ids} onChange={(niche_ids) => require({ niche_ids })} />
              </Group>
              <Group label={es ? "Idiomas" : "Languages"}>
                <Chips label={es ? "Idiomas" : "Languages"} options={Object.entries(languages).map(([key, name]) => [key, name[lang]])}
                  chosen={requirements.languages} onChange={(next) => require({ languages: next })} />
              </Group>
              <Group label={es ? "Teléfono" : "Phone"}>
                <Chips label={es ? "Teléfono" : "Phone"} options={Object.entries(devices)} chosen={requirements.devices} onChange={(devices) => require({ devices })} />
              </Group>
              <Group label={es ? "Estados de México" : "States of Mexico"}>
                <Chips label={es ? "Estados de México" : "States of Mexico"} options={Object.entries(states)} chosen={requirements.states} onChange={(next) => require({ states: next })} />
              </Group>
            </div>
          </details>
          <Problem of={errors.form} />
          <div className={hub.actions}>
            <button type="submit" className={hub.primaryBtn}>
              {busy ? (es ? "Guardando..." : "Saving...") : es ? "Guardar borrador" : "Save draft"}
            </button>
          </div>
        </Section>
      </fieldset>
    </form>
  );
}

/** A group of buttons has its own label, so this one is only seen. */
function Group({ label, hint, error, children }: { label: string; hint?: string; error?: Text; children: ReactNode }) {
  return (
    <div className="grid min-w-0 gap-2">
      <div>
        <p aria-hidden="true" className="text-sm font-semibold">{label}</p>
        {hint && <p className={hub.hint}>{hint}</p>}
      </div>
      {children}
      <Problem of={error} />
    </div>
  );
}
