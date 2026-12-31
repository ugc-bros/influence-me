"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Briefcase, Check, Users } from "lucide-react";
import { toast } from "sonner";
import { Loading } from "@/app/onboarding/CreatorParts";
import type { Loaded } from "@/components/BrandPage";
import { TierBadge } from "@/components/UiBadges";
import { CloseButton, SegmentedControl, TextField } from "@/components/ui";
import { callApi } from "@/lib/api-client";
import { kinds, pesos } from "@/lib/brand-onboarding";
import type { Campaign as Saved } from "@/lib/campaign-form";
import type { Text } from "@/lib/creator-onboarding";
import type { CreatorTier } from "@/lib/domain";
import type { RateCard } from "@/lib/first-campaign";
import { useLocale } from "@/lib/i18n";
import type { Account } from "@/lib/use-account";
import hub from "./brand/hub.module.css";
import styles from "./CreatorOpportunities.module.css";

type Campaign = Saved & { rate_card_id: string };
type Candidacy = {
  id: string;
  campaign_id: string;
  origin: "application" | "invitation";
  status: keyof typeof statuses;
  proposed_amount_cents: number | null;
  campaign: Campaign;
};
type Band = { min: number; max: number } | null;
type Data = { campaigns: Campaign[]; candidacies: Candidacy[]; level: CreatorTier; status: string; card?: RateCard };

const statuses = {
  invited: ["Invitation", "Invitación"],
  pending: ["Under review", "En revisión"],
  accepted: ["Accepted", "Aceptada"],
  declined: ["Declined", "Rechazada"],
  expired: ["Expired", "Vencida"],
  withdrawn: ["Withdrawn", "Retirada"],
  contracted: ["Contracted", "Contratada"],
} satisfies Record<string, Text>;

const refusals: Record<string, Text> = {
  candidacy_exists: ["You already have a candidacy in this campaign.", "Ya tienes una candidatura en esta campaña."],
  campaign_not_open: ["This campaign no longer takes applications.", "Esta campaña ya no acepta postulaciones."],
  campaign_not_found: ["We could not find this campaign.", "No encontramos esta campaña."],
  level_not_met: ["Your level does not reach the minimum of this campaign.", "Tu nivel no alcanza el mínimo de esta campaña."],
  creator_not_active: ["You can apply once your profile is approved.", "Podrás postularte cuando aprobemos tu perfil."],
  not_your_turn: ["You already answered this invitation.", "Ya respondiste esta invitación."],
  candidacy_not_waiting: ["This one no longer waits for an answer.", "Esta ya no espera respuesta."],
  candidacy_changed: ["It changed while you answered. Check it and try again.", "Cambió mientras respondías. Revísala e intenta de nuevo."],
  creator_suspended: ["Your profile is suspended and cannot apply.", "Tu perfil está suspendido y no puede postularse."],
};

const endings = {
  decline: {
    label: ["Decline invitation", "Rechazar invitación"], done: ["Invitation declined", "Invitación rechazada"],
    ask: ["Decline this invitation? You cannot join this campaign later.", "¿Rechazar esta invitación? Después no podrás entrar a esta campaña."],
  },
  withdraw: {
    label: ["Withdraw application", "Retirar postulación"], done: ["Application withdrawn", "Postulación retirada"],
    ask: ["Withdraw your application? You cannot apply to this campaign again.", "¿Retirar tu postulación? No podrás postularte de nuevo a esta campaña."],
  },
} satisfies Record<string, Record<"label" | "done" | "ask", Text>>;

const failed = () => ({ data: undefined, code: "internal" });

async function load(): Promise<Loaded<Data>> {
  const [open, mine, creator, card] = await Promise.all([
    callApi<{ campaigns: Campaign[] }>("/api/v1/campaigns").catch(failed),
    callApi<{ candidacies: Candidacy[] }>("/api/v1/me/candidacies").catch(failed),
    callApi<{ level: CreatorTier; status: string }>("/api/v1/me/creator").catch(failed),
    callApi<RateCard>("/api/v1/rate-cards/current").catch(failed),
  ]);
  if (!open.data) return { code: open.code };
  if (!mine.data) return { code: mine.code };
  if (!creator.data) return { code: creator.code };
  // Without the card the form has no hint, and the API still checks the price.
  return { data: { ...open.data, ...mine.data, level: creator.data.level, status: creator.data.status, card: card.data } };
}

/** The prices the creator can ask for. Unknown when the campaign has an older rate card than the current one. */
function bandOf({ card, level }: Data, campaign: Campaign): Band {
  if (card?.id !== campaign.rate_card_id) return null;
  const rates = card.level_rates.find(
    (row) => row.contract_kind === campaign.kind && row.level === (campaign.half_time ? campaign.min_level : level),
  );
  if (!rates) return null;
  if (!campaign.half_time) return { min: rates.band_min_cents, max: rates.band_max_cents };
  return rates.half_time_cents === null ? null : { min: rates.half_time_cents, max: rates.half_time_cents };
}

/** The open campaigns of a signed-in creator and their candidacies, from the API. */
export function LiveOpportunities({ account }: { account: Account }) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const userId = account.kind === "signed-in" ? account.id : null;
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["opportunities", userId],
    queryFn: () => load().catch(failed),
    enabled: userId !== null,
    // Read again on each visit, but never while someone is writing.
    staleTime: Infinity,
    gcTime: 0,
  });
  const [tab, setTab] = useState<"open" | "mine">("open");
  const [openId, setOpenId] = useState<string | null>(null);
  const loaded = data?.data;
  const code = isFetching ? undefined : data?.code;

  const unverified = loaded?.status === "onboarding" || loaded?.status === "in_review";
  const mine = new Map(loaded?.candidacies.map((candidacy) => [candidacy.campaign_id, candidacy]));
  const rows = tab === "open" ? (loaded?.campaigns ?? []) : (loaded?.candidacies.map(({ campaign }) => campaign) ?? []);
  const shown = openId ? (loaded?.campaigns.find(({ id }) => id === openId) ?? mine.get(openId)?.campaign) : undefined;
  const chosen = shown && mine.get(shown.id);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1>{es ? "Campañas de marcas" : "Brand campaigns"}</h1>
          <p className={styles.headerSub}>
            {es ? "Postúlate con tu Precio a las campañas abiertas de tu nivel." : "Apply with your price to the open campaigns of your level."}
          </p>
        </div>
      </header>

      {!loaded && code === "not_creator" && (
        <div className={hub.empty}>
          <strong>{es ? "Esta cuenta todavía no tiene un perfil de creador" : "This account does not have a creator profile yet"}</strong>
          <Link href="/onboarding?role=creator" className={hub.primaryBtn}>{es ? "Crear tu perfil" : "Create your profile"}</Link>
        </div>
      )}
      {!loaded && code !== "not_creator" && (
        <Loading code={code} what={["the campaigns", "las campañas"]} onRetry={() => refetch()} />
      )}

      {loaded && (
        <>
          <SegmentedControl
            label={es ? "Qué campañas ver" : "Which campaigns to see"}
            variant="studio"
            value={tab}
            onChange={setTab}
            className={styles.scopeControl}
            options={[
              { value: "open" as const, label: es ? "Abiertas" : "Open", count: loaded.campaigns.length },
              { value: "mine" as const, label: es ? "Mis candidaturas" : "My candidacies", count: loaded.candidacies.length },
            ]}
          />

          {rows.length === 0 && (
            <section className={styles.emptyCard}>
              <Briefcase size={24} className={styles.emptyIcon} aria-hidden="true" />
              <h3>
                {tab === "open"
                  ? unverified
                    ? es ? "Verás las campañas cuando aprobemos tu perfil" : "You will see the campaigns once your profile is approved"
                    : es ? "No hay campañas abiertas para tu nivel" : "There are no open campaigns for your level"
                  : es ? "Aún no te postulas a una campaña" : "You have not applied to a campaign yet"}
              </h3>
              {tab === "open" && unverified && (
                <Link href="/onboarding?role=creator" className={styles.primaryBtn}>{es ? "Ver mi registro" : "See my sign-up"}</Link>
              )}
              {tab === "mine" && (
                <button type="button" className={styles.primaryBtn} onClick={() => setTab("open")}>
                  {es ? "Ver campañas abiertas" : "See open campaigns"}
                </button>
              )}
            </section>
          )}

          <section className={styles.dealsGrid} aria-label={es ? "Campañas" : "Campaigns"}>
            {rows.map((campaign) => {
              const candidacy = mine.get(campaign.id);
              return (
                <article key={campaign.id} className={styles.dealCard}>
                  <div className={styles.dealHead}>
                    <Terms campaign={campaign} />
                    {candidacy && <span className={styles.appliedPill}>{statuses[candidacy.status][lang]}</span>}
                  </div>
                  <div>
                    <h2 className={styles.dealTitle}>{campaign.title}</h2>
                    <p className={styles.dealExcerpt}>{campaign.brief}</p>
                  </div>
                  <div className={styles.payStrip}>
                    <Pay campaign={campaign} candidacy={candidacy} />
                    <div className={styles.specChips}>
                      <span className={styles.specItem}>
                        <Users size={12} aria-hidden="true" />
                        <span>{campaign.slots} {es ? "lugares" : "spots"}</span>
                      </span>
                    </div>
                  </div>
                  <div className={styles.dealFoot}>
                    <span />
                    <div className={styles.footBtns}>
                      <button type="button" className={candidacy && candidacy.status !== "invited" ? styles.inspectBtn : styles.applyBtn} onClick={() => setOpenId(campaign.id)}>
                        <span>{!candidacy ? (es ? "Postularme" : "Apply") : candidacy.status === "invited" ? (es ? "Responder" : "Answer") : es ? "Ver brief" : "View brief"}</span>
                        {(!candidacy || candidacy.status === "invited") && <ArrowRight size={13} className={styles.limeArrow} aria-hidden="true" />}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        </>
      )}

      {loaded && shown && (
        <dialog
          // The native dialog keeps the focus inside and closes with Escape.
          ref={(element) => { if (element && !element.open) element.showModal(); }}
          className={`${styles.drawerBackdrop} ${styles.liveDrawer}`}
          aria-labelledby="campaign-title"
          onClose={() => setOpenId(null)}
          onClick={(event) => { if (event.target === event.currentTarget) setOpenId(null); }}
        >
          <aside className={styles.drawerPanel}>
            <div className={styles.drawerHead}>
              <div>
                <Terms campaign={shown} />
                <h2 id="campaign-title" className={styles.drawerTitle}>{shown.title}</h2>
              </div>
              <CloseButton onClick={() => setOpenId(null)} label={es ? "Cerrar" : "Close"} />
            </div>
            <div className={styles.drawerBody}>
              <Pay campaign={shown} candidacy={chosen} />
              <div className={styles.drawerSection}>
                <span className={styles.drawerOverline}>Brief</span>
                <p className={`${styles.drawerParagraph} whitespace-pre-line`}>{shown.brief}</p>
              </div>
            </div>
            {chosen && chosen.status !== "invited" ? (
              <div className={styles.drawerFoot}>
                <div className={styles.appliedBanner}>
                  <Check size={18} aria-hidden="true" />
                  <strong>{es ? "Tu candidatura" : "Your candidacy"}: {statuses[chosen.status][lang]}</strong>
                </div>
                {(chosen.status === "accepted" || chosen.status === "contracted") && (
                  <Link href="/app/creator/contracts" className={hub.textLink}>{es ? "Ver tus contratos" : "See your contracts"}</Link>
                )}
                {chosen.origin === "application" && chosen.status === "pending" && <End id={chosen.id} action="withdraw" onAnswer={refetch} />}
              </div>
            ) : (
              <Apply
                key={shown.id}
                campaign={shown}
                band={bandOf(loaded, shown)}
                invitation={chosen}
                onAnswer={(saved) => {
                  refetch();
                  if (!saved) return;
                  setOpenId(null);
                  toast.success(chosen ? (es ? "Respuesta enviada" : "Answer sent") : es ? "Postulación enviada" : "Application sent");
                }}
              />
            )}
          </aside>
        </dialog>
      )}
    </div>
  );
}

function Terms({ campaign }: { campaign: Campaign }) {
  const lang = useLocale()[0] === "es" ? 1 : 0;
  return (
    <div className={styles.brandTitleRow}>
      <span className={styles.formatPill}>{kinds[campaign.kind].name[lang]}</span>
      <TierBadge tier={campaign.min_level} />
      {campaign.half_time && <span className={styles.formatPill}>{["Half time", "Medio tiempo"][lang]}</span>}
    </div>
  );
}

/** The creator's price once they have one. Before that, the rate the brand offers. */
function Pay({ campaign, candidacy }: { campaign: Campaign; candidacy?: Candidacy }) {
  const lang = useLocale()[0] === "es" ? 1 : 0;
  const price = candidacy?.proposed_amount_cents ?? null;
  return (
    <div className={styles.payLeft}>
      <strong className={styles.payHeadline}>{pesos(price ?? campaign.offered_amount_cents, lang)}</strong>
      <span className={styles.paySub}>
        {price !== null ? ["Your price", "Tu Precio"][lang] : ["Rate the brand offers", "Tarifa que ofrece la marca"][lang]}
        {campaign.brand_bonus_cents > 0 && ` · ${["Bonus", "Bono"][lang]} ${pesos(campaign.brand_bonus_cents, lang)}`}
      </span>
    </div>
  );
}

/** Declines an invitation or withdraws an application, which cannot be undone. */
function End({ id, action, onAnswer }: { id: string; action: keyof typeof endings; onAnswer: () => void }) {
  const lang = useLocale()[0] === "es" ? 1 : 0;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Text>();
  const { label, ask, done } = endings[action];

  async function end() {
    if (busy || !window.confirm(ask[lang])) return;
    setBusy(true);
    setError(undefined);
    const { code } = await callApi(`/api/v1/candidacies/${id}/${action}`, undefined, "POST").catch(failed);
    setBusy(false);
    if (code) setError(refusals[code] ?? ["We could not save the change. Please try again.", "No pudimos guardar el cambio. Inténtalo de nuevo."]);
    else toast.success(done[lang]);
    if (!code || code in refusals) onAnswer();
  }

  return (
    <>
      {error && <p role="alert" className="text-sm text-error">{error[lang]}</p>}
      <button type="button" className={hub.quietBtn} disabled={busy} onClick={end}>{label[lang]}</button>
    </>
  );
}

/** Applies with the creator's price or, with an invitation, answers it. */
function Apply({ campaign, band, invitation, onAnswer }: {
  campaign: Campaign;
  band: Band;
  invitation?: Candidacy;
  onAnswer: (saved: boolean) => void;
}) {
  const lang = useLocale()[0] === "es" ? 1 : 0;
  const [price, setPrice] = useState("");
  const [error, setError] = useState<Text>();
  const [busy, setBusy] = useState(false);
  const fixed = band && band.min === band.max ? band.min : null;
  const range: Text | undefined = band && fixed === null
    ? [`Write an amount from ${pesos(band.min, 0)} to ${pesos(band.max, 0)}.`, `Escribe un monto de ${pesos(band.min, 1)} a ${pesos(band.max, 1)}.`]
    : undefined;
  const outside: Text = range ?? ["This price is outside the range of your level.", "Este Precio está fuera del rango de tu nivel."];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const cents = fixed ?? (price.trim() ? Math.round(Number(price.replaceAll(",", "")) * 100) : NaN);
    if (!(cents > 0) || (band && (cents < band.min || cents > band.max))) return setError(outside);

    setBusy(true);
    const answer = await callApi(invitation ? `/api/v1/candidacies/${invitation.id}/respond` : `/api/v1/campaigns/${campaign.id}/candidacies`, { proposed_amount_cents: cents }).catch(failed);
    setBusy(false);
    if (answer.data) return onAnswer(true);
    const code = answer.code ?? "internal";
    setError(
      code === "invalid_proposed_amount_cents"
        ? outside
        : (refusals[code] ?? ["We could not send your price. Please try again.", "No pudimos enviar tu Precio. Inténtalo de nuevo."]),
    );
    // The lists are out of date when the campaign closed or the candidacy already exists.
    if (code in refusals) onAnswer(false);
  }

  return (
    <form onSubmit={submit} noValidate className={styles.drawerFoot}>
      {fixed === null ? (
        <TextField
          id="price"
          label={["Your price, in pesos", "Tu Precio, en pesos"][lang]}
          inputMode="decimal"
          value={price}
          onChange={(event) => { setPrice(event.target.value); setError(undefined); }}
          hint={range?.[lang]}
          error={error?.[lang]}
          disabled={busy}
        />
      ) : (
        <>
          <p className={styles.drawerParagraph}>
            {["In half time your price is", "En medio tiempo tu Precio es"][lang]} <strong>{pesos(fixed, lang)}</strong>.
          </p>
          {error && <p role="alert" className="text-sm text-error">{error[lang]}</p>}
        </>
      )}
      <button type="submit" className={styles.drawerSubmitBtn} disabled={busy}>
        <span>{busy ? ["Sending...", "Enviando..."][lang] : (invitation ? ["Send my price", "Enviar mi Precio"] : ["Send application", "Enviar postulación"])[lang]}</span>
        <ArrowRight size={15} className={styles.limeArrow} aria-hidden="true" />
      </button>
      {invitation && <End id={invitation.id} action="decline" onAnswer={() => onAnswer(false)} />}
    </form>
  );
}
