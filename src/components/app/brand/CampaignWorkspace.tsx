"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { motion } from "motion/react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  Send,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { CampaignBrief } from "@/components/CampaignBrief";
import { TierBadge } from "@/components/UiBadges";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import {
  ACCEPTED_INVITES,
  DAY1,
  DAY7,
  DAY9,
  campaignById,
  campaignProgress,
  currentPayouts,
  deliverablesOf,
  formatUsd,
  formatViews,
  resultsFor,
  statusOf,
  tx,
  updateBrandDemo,
  weeklyCost,
  type CampaignId,
  type DeliverableStatus,
  type DemoCampaign,
  type DemoDeliverable,
} from "@/lib/brand-demo";
import { SAMPLE_BRIEFS } from "@/lib/brand-demo-briefs";
import { useLocale } from "@/lib/i18n";
import {
  creatorOf,
  dayDate,
  dayText,
  fmtDay,
  relativeDay,
  replaceHash,
  useBrandDemo,
  useHash,
  useToday,
} from "@/lib/use-brand-demo";
import { useAccount } from "@/lib/use-account";
import { useSavedCampaign } from "@/lib/use-saved-campaigns";
import { AssignCreator } from "../AssignCreator";
import { Face, StatusChip, creatorName } from "./bits";
import { ResultsPanel } from "./ResultsPanel";
import hub from "./hub.module.css";
import styles from "./workspace.module.css";

const TABS = ["overview", "brief", "creators", "content", "results", "payouts"] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, [string, string]> = {
  overview: ["Overview", "Resumen"],
  brief: ["Brief", "Brief"],
  creators: ["Creators", "Creadores"],
  content: ["Content", "Contenido"],
  results: ["Results", "Resultados"],
  payouts: ["Payouts", "Pagos"],
};

function useTab(): [Tab, (tab: Tab) => void] {
  const hash = useHash();
  const tab = (TABS as readonly string[]).includes(hash) ? (hash as Tab) : "overview";
  return [tab, (next) => replaceHash(next === "overview" ? "" : next)];
}

export function CampaignWorkspace({ id }: { id: string }) {
  const { kind } = useAccount();
  const sample = campaignById(id);
  // A real account has no sample campaigns: the id is looked up among its saved briefs.
  if (sample && (kind === "demo" || kind === "signed-out")) return <SampleWorkspace campaign={sample} />;
  return <SavedWorkspace id={id} />;
}

function Frame({
  es,
  title,
  chips,
  meta,
  actions,
  tab,
  setTab,
  counts,
  children,
}: {
  es: boolean;
  title: string;
  chips: ReactNode;
  meta: ReactNode[];
  actions?: ReactNode;
  tab: Tab;
  setTab: (tab: Tab) => void;
  counts?: Partial<Record<Tab, number>>;
  children: ReactNode;
}) {
  return (
    <div className={hub.page}>
      <Link href="/app/brand/campaigns" className={styles.back}>
        <ArrowLeft size={15} aria-hidden="true" />
        <span>{es ? "Campañas" : "Campaigns"}</span>
      </Link>
      <header className={hub.header}>
        <div className={hub.headerText}>
          <div className={styles.chips}>{chips}</div>
          <div className={hub.titleLine}>
            <h1>{title}</h1>
          </div>
          <p className={hub.headerSub}>
            {meta.map((item, i) => (
              <span key={i} style={{ display: "contents" }}>
                {i > 0 && (
                  <span className={hub.metaDot} aria-hidden="true">
                    ·
                  </span>
                )}
                <span>{item}</span>
              </span>
            ))}
          </p>
        </div>
        {actions && <div className={hub.headerActions}>{actions}</div>}
      </header>
      <nav className={styles.tabs} role="tablist" aria-label={es ? "Secciones de la campaña" : "Campaign sections"}>
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            className={`${styles.tab} ${tab === t ? styles.tabOn : ""}`}
            onClick={() => setTab(t)}
          >
            {TAB_LABEL[t][es ? 1 : 0]}
            {counts?.[t] ? <span className={styles.tabCount}>{counts[t]}</span> : null}
            {tab === t && (
              <motion.span
                layoutId="workspace-tab-bar"
                className={styles.tabBar}
                transition={{ type: "spring", stiffness: 520, damping: 40, mass: 0.7 }}
                aria-hidden="true"
              />
            )}
          </button>
        ))}
      </nav>
      <div key={tab} role="tabpanel" className={`${styles.panel} ${hub.enter}`}>
        {children}
      </div>
    </div>
  );
}

function FormatChip({ format, es }: { format: "classic_ugc" | "canvas"; es: boolean }) {
  return (
    <span className={styles.formatChip}>
      {format === "canvas" ? (es ? "Canvas · 30 posts al mes" : "Canvas · 30 posts a month") : "Classic UGC"}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Sample campaigns.

const COLUMNS: { id: string; label: [string, string]; statuses: DeliverableStatus[] }[] = [
  { id: "filming", label: ["Filming", "Grabando"], statuses: ["planned", "filming"] },
  { id: "review", label: ["In review", "En revisión"], statuses: ["review", "changes"] },
  { id: "approved", label: ["Approved", "Aprobado"], statuses: ["approved", "scheduled"] },
  { id: "published", label: ["Published", "Publicado"], statuses: ["published"] },
];

function SampleWorkspace({ campaign: c }: { campaign: DemoCampaign }) {
  const [locale] = useLocale();
  const es = locale === "es";
  const [tab, setTab] = useTab();
  const state = useBrandDemo();
  const today = useToday();
  const day = (offset: number) => fmtDay(dayDate(today, offset), es);

  const all = deliverablesOf(c.id);
  // Canvas shows this month's 30 posts; earlier months live in Results.
  const items = c.format === "canvas" ? all.filter((d) => d.id.startsWith("cv-3-")) : all;
  const withStatus = items.map((d) => ({ d, status: statusOf(d, state) }));
  const inReview = withStatus.filter((x) => x.status === "review");
  const invites = ACCEPTED_INVITES.filter((i) => i.campaignId === c.id);
  const pendingInvites = invites.filter((i) => !state.briefsSent.includes(i.creator));
  const progress = campaignProgress(c, state);
  const results = resultsFor(c.id);
  const cost = weeklyCost(c.weeklyPayUsd);
  const brief = SAMPLE_BRIEFS[c.id as CampaignId][es ? "es" : "en"];

  function sendBrief(handle: string) {
    updateBrandDemo((s) => ({ briefsSent: [...s.briefsSent, handle] }));
    toast.success(es ? `Brief enviado a ${creatorName(handle)}` : `Brief sent to ${creatorName(handle)}`);
  }

  const next = withStatus
    .filter((x) => x.status === "filming" || x.status === "planned" || x.status === "scheduled")
    .sort((a, b) => a.d.day - b.d.day)[0];

  let body: ReactNode = null;
  if (tab === "overview") {
    body = (
      <div className={styles.overview}>
        <section className={hub.card}>
          <div className={hub.cardHead}>
            <h2>{es ? "Siguiente paso" : "Next step"}</h2>
          </div>
          {inReview.length > 0 ? (
            <NextStep
              thumb={inReview[0].d.thumb}
              title={
                es
                  ? `${creatorName(inReview[0].d.creator)} entregó ${tx(inReview[0].d.title, es)}`
                  : `${creatorName(inReview[0].d.creator)} sent ${tx(inReview[0].d.title, es)}`
              }
              detail={es ? "La IA ya lo revisó contra el brief" : "AI already checked it against the brief"}
              action={
                <Link href={`/app/brand/reviews#${inReview[0].d.id}`} className={hub.primaryBtn}>
                  {es ? "Revisar" : "Review"}
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              }
            />
          ) : pendingInvites.length > 0 ? (
            <NextStep
              handle={pendingInvites[0].creator}
              title={es ? `${creatorName(pendingInvites[0].creator)} aceptó tu invitación` : `${creatorName(pendingInvites[0].creator)} accepted your invite`}
              detail={es ? "Envíale el brief para que empiece a grabar" : "Send the brief so they can start filming"}
              action={
                <button type="button" className={hub.primaryBtn} onClick={() => sendBrief(pendingInvites[0].creator)}>
                  <Send size={14} aria-hidden="true" />
                  {es ? "Enviar brief" : "Send brief"}
                </button>
              }
            />
          ) : next ? (
            <NextStep
              handle={next.d.creator}
              title={es ? "Todo al día" : "All caught up"}
              detail={
                es
                  ? `Próximo: ${tx(next.d.title, es)} de ${creatorName(next.d.creator)}, ${relativeDay(next.d.day, es, today)}`
                  : `Next: ${tx(next.d.title, es)} by ${creatorName(next.d.creator)}, ${relativeDay(next.d.day, es, today)}`
              }
            />
          ) : (
            <NextStep title={es ? "Todo al día" : "All caught up"} detail={es ? "No hay entregas pendientes." : "No deliveries pending."} />
          )}

          <div className={styles.progress}>
            <div className={styles.progressHead}>
              <span>{c.format === "canvas" ? (es ? "Publicados este mes" : "Posted this month") : es ? "Videos aprobados" : "Videos approved"}</span>
              <strong>
                {progress.done} / {progress.total}
              </strong>
            </div>
            <span className={styles.bar} aria-hidden="true">
              <i style={{ width: `${(progress.done / progress.total) * 100}%` }} />
            </span>
            <div className={styles.statusCounts}>
              {COLUMNS.map((col) => (
                <button key={col.id} type="button" onClick={() => setTab("content")}>
                  <strong>{withStatus.filter((x) => col.statuses.includes(x.status)).length}</strong>
                  <span>{col.label[es ? 1 : 0]}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <div className={styles.side}>
          <section className={hub.card}>
            <span className={hub.overline}>{es ? "Esta semana" : "This week"}</span>
            <strong className={styles.big}>{formatUsd(cost.total)}</strong>
            <span className={hub.muted} style={{ fontSize: "0.8rem" }}>
              {es
                ? `${formatUsd(cost.pay)} a creadores + comisiones · se libera el ${day(DAY9)}`
                : `${formatUsd(cost.pay)} to creators + fees · released ${day(DAY9)}`}
            </span>
            <button type="button" className={hub.textLink} onClick={() => setTab("payouts")}>
              {es ? "Ver pagos" : "See payouts"} <ArrowRight size={14} aria-hidden="true" />
            </button>
          </section>
          <section className={hub.card}>
            <span className={hub.overline}>{es ? "Vistas · 28 días" : "Views · 28 days"}</span>
            <strong className={styles.big}>{formatViews(results.views)}</strong>
            <span className={hub.muted} style={{ fontSize: "0.8rem" }}>
              {results.posts > 0
                ? es
                  ? `${results.posts} ${results.posts === 1 ? "video publicado" : "videos publicados"}`
                  : `${results.posts} ${results.posts === 1 ? "video" : "videos"} published`
                : es ? "Aún sin videos publicados" : "No videos published yet"}
            </span>
            <button type="button" className={hub.textLink} onClick={() => setTab("results")}>
              {es ? "Ver resultados" : "See results"} <ArrowRight size={14} aria-hidden="true" />
            </button>
          </section>
        </div>
      </div>
    );
  } else if (tab === "brief") {
    body = <CampaignBrief brief={brief} es={es} />;
  } else if (tab === "creators") {
    body = (
      <section className={hub.card}>
        <ul className={styles.people}>
          {c.creators.map((handle) => {
            const creator = creatorOf(handle);
            const theirs = items.filter((d) => d.creator === handle);
            const done = theirs.filter((d) => ["approved", "scheduled", "published"].includes(statusOf(d, state))).length;
            return (
              <li key={handle} className={styles.person}>
                <Face handle={handle} size={44} />
                <div className={styles.personText}>
                  <strong>
                    {creatorName(handle)} {creator && <TierBadge tier={creator.tier as "bronze" | "silver" | "gold"} />}
                  </strong>
                  <span>
                    {creator?.location} · {creator?.onTime} {es ? "a tiempo" : "on time"} ·{" "}
                    {c.format === "canvas"
                      ? es ? `${done} posts este mes` : `${done} posts this month`
                      : es ? `${done} de ${theirs.length} videos listos` : `${done} of ${theirs.length} videos done`}
                  </span>
                </div>
                <span className={`${hub.chip} ${hub.chip_approved}`}>{es ? "Contratado" : "Hired"}</span>
              </li>
            );
          })}
          {invites.map((invite) => {
            const sent = state.briefsSent.includes(invite.creator);
            const creator = creatorOf(invite.creator);
            return (
              <li key={invite.creator} className={styles.person}>
                <Face handle={invite.creator} size={44} />
                <div className={styles.personText}>
                  <strong>{creatorName(invite.creator)}</strong>
                  <span>
                    {creator?.location} · {sent ? (es ? "brief enviado, prepara su primer video" : "brief sent, preparing a first video") : es ? "aceptó tu invitación" : "accepted your invite"}
                  </span>
                </div>
                {sent ? (
                  <span className={`${hub.chip} ${hub.chip_scheduled}`}>{es ? "Brief enviado" : "Brief sent"}</span>
                ) : (
                  <button type="button" className={hub.quietBtn} onClick={() => sendBrief(invite.creator)}>
                    <Send size={14} aria-hidden="true" />
                    {es ? "Enviar brief" : "Send brief"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <Link href="/app/brand/creators" className={hub.textLink}>
          <UserPlus size={14} aria-hidden="true" />
          {es ? "Invitar más creadores" : "Invite more creators"}
        </Link>
      </section>
    );
  } else if (tab === "content") {
    body = (
      <div className={styles.board}>
        {COLUMNS.map((col) => {
          const cards = withStatus
            .filter((x) => col.statuses.includes(x.status))
            .sort((a, b) => (col.id === "published" ? b.d.day - a.d.day : a.d.day - b.d.day));
          const shown = cards.slice(0, 6);
          return (
            <section key={col.id} className={styles.column} aria-label={col.label[es ? 1 : 0]}>
              <header>
                <strong>{col.label[es ? 1 : 0]}</strong>
                <span>{cards.length}</span>
              </header>
              {shown.length === 0 && <p className={styles.columnEmpty}>{es ? "Nada aquí" : "Nothing here"}</p>}
              {shown.map(({ d, status }) => (
                <ContentCard key={d.id} d={d} status={status} es={es} day={relativeDay(d.day, es, today)} />
              ))}
              {cards.length > shown.length && (
                <button type="button" className={styles.more} onClick={() => setTab("results")}>
                  {es ? `+${cards.length - shown.length} más en Resultados` : `+${cards.length - shown.length} more in Results`}
                </button>
              )}
            </section>
          );
        })}
      </div>
    );
  } else if (tab === "results") {
    body = <ResultsPanel campaignId={c.id} es={es} />;
  } else {
    const lines = currentPayouts(state, dayText(today, DAY9)).filter((l) => l.campaignId === c.id);
    body = <PayoutsTab es={es} pay={c.weeklyPayUsd} day={day} lines={lines} />;
  }

  return (
    <Frame
      es={es}
      title={tx(c.title, es)}
      chips={
        <>
          <FormatChip format={c.format} es={es} />
          <TierBadge tier={c.tier} />
          {c.platforms.map((p) => (
            <PlatformMark key={p} platform={p} size={16} />
          ))}
        </>
      }
      meta={[
        c.creators.map(creatorName).join(", "),
        es ? `Desde el ${day(c.startDay)}` : `Since ${day(c.startDay)}`,
        es ? `${formatUsd(c.weeklyPayUsd)} por semana a creadores` : `${formatUsd(c.weeklyPayUsd)} a week to creators`,
      ]}
      actions={
        inReview.length > 0 ? (
          <Link href={`/app/brand/reviews#${inReview[0].d.id}`} className={hub.primaryBtn}>
            {es ? `Revisar (${inReview.length})` : `Review (${inReview.length})`}
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        ) : (
          <Link href="/app/brand/creators" className={hub.ghostBtn}>
            <UserPlus size={15} aria-hidden="true" />
            {es ? "Invitar creador" : "Invite creator"}
          </Link>
        )
      }
      tab={tab}
      setTab={setTab}
      counts={{ content: inReview.length, creators: pendingInvites.length }}
    >
      {body}
    </Frame>
  );
}

function NextStep({
  thumb,
  handle,
  title,
  detail,
  action,
}: {
  thumb?: string;
  handle?: string;
  title: string;
  detail: string;
  action?: ReactNode;
}) {
  return (
    <div className={styles.next}>
      {thumb ? (
        <Image src={thumb} alt="" width={44} height={56} className={styles.nextThumb} />
      ) : handle ? (
        <Face handle={handle} size={44} />
      ) : (
        <span className={styles.nextIcon} aria-hidden="true">
          <CheckCircle2 size={20} />
        </span>
      )}
      <div>
        <strong>{title}</strong>
        <span>{detail}</span>
      </div>
      {action}
    </div>
  );
}

function ContentCard({
  d,
  status,
  es,
  day,
}: {
  d: DemoDeliverable;
  status: DeliverableStatus;
  es: boolean;
  day: string;
}) {
  const inner = (
    <>
      <Image src={d.thumb} alt="" width={40} height={52} className={styles.cardThumb} />
      <span className={styles.cardText}>
        <strong>{tx(d.title, es)}</strong>
        <span>
          {creatorName(d.creator)} · {day}
        </span>
        <span className={styles.cardMeta}>
          <PlatformMark platform={d.platform} size={13} />
          {status === "published" && d.views ? (
            <span>
              {formatViews(d.views)} {es ? "vistas" : "views"}
            </span>
          ) : (
            <StatusChip status={status} es={es} />
          )}
        </span>
      </span>
    </>
  );
  if (status === "review" || status === "changes") {
    return (
      <Link href={`/app/brand/reviews#${d.id}`} className={`${styles.card} ${styles.cardLink}`}>
        {inner}
      </Link>
    );
  }
  return <div className={styles.card}>{inner}</div>;
}

function PayoutsTab({
  es,
  pay,
  day,
  lines,
  note,
}: {
  es: boolean;
  pay: number;
  day: (offset: number) => string;
  lines?: ReturnType<typeof currentPayouts>;
  note?: string;
}) {
  const cost = weeklyCost(pay);
  return (
    <div className={styles.overview}>
      <section className={hub.card}>
        <div className={hub.cardHead}>
          <h2>{es ? "Esta semana" : "This week"}</h2>
          <span className={hub.muted} style={{ fontSize: "0.8rem" }}>
            {es ? `Cobrado el ${day(DAY1)}` : `Charged ${day(DAY1)}`}
          </span>
        </div>
        {lines && lines.length > 0 ? (
          <ul className={styles.people}>
            {lines.map((l) => (
              <li key={l.id} className={styles.person}>
                <Face handle={l.creator} size={36} />
                <div className={styles.personText}>
                  <strong>{creatorName(l.creator)}</strong>
                  <span>{tx(l.note, es)}</span>
                </div>
                <strong>{formatUsd(l.payUsd)}</strong>
              </li>
            ))}
          </ul>
        ) : (
          <p className={hub.muted} style={{ fontSize: "0.86rem" }}>
            {note}
          </p>
        )}
        <dl className={styles.breakdown}>
          <div>
            <dt>{es ? "A creadores" : "To creators"}</dt>
            <dd>{formatUsd(cost.pay)}</dd>
          </div>
          <div>
            <dt>{es ? "Comisión Onset 10 %" : "Onset fee 10%"}</dt>
            <dd>{formatUsd(cost.fee)}</dd>
          </div>
          <div>
            <dt>{es ? "Procesamiento 4.5 %" : "Processing 4.5%"}</dt>
            <dd>{formatUsd(cost.processing)}</dd>
          </div>
          <div className={styles.total}>
            <dt>{es ? "Total de la semana" : "Weekly total"}</dt>
            <dd>{formatUsd(cost.total)}</dd>
          </div>
        </dl>
      </section>
      <section className={hub.card}>
        <div className={hub.cardHead}>
          <h2>{es ? "Cómo se paga" : "How payment works"}</h2>
        </div>
        <ol className={styles.cycle}>
          <li>
            <strong>{es ? `Día 1 · ${day(DAY1)}` : `Day 1 · ${day(DAY1)}`}</strong>
            <span>{es ? "Se cobra la semana a tu tarjeta" : "The week is charged to your card"}</span>
          </li>
          <li>
            <strong>{es ? `Día 7 · ${day(DAY7)}` : `Day 7 · ${day(DAY7)}`}</strong>
            <span>{es ? "La IA revisa entregas; puedes objetar 48 h" : "AI checks deliveries; you can object for 48 h"}</span>
          </li>
          <li>
            <strong>{es ? `Día 9 · ${day(DAY9)}` : `Day 9 · ${day(DAY9)}`}</strong>
            <span>{es ? "Se libera a los creadores" : "Released to creators"}</span>
          </li>
        </ol>
        <Link href="/app/brand/payouts" className={hub.textLink}>
          {es ? "Todos los pagos" : "All payouts"} <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Briefs saved from the campaign builder.

function SavedWorkspace({ id }: { id: string }) {
  const [locale] = useLocale();
  const es = locale === "es";
  const [tab, setTab] = useTab();
  const today = useToday();
  const day = (offset: number) => fmtDay(dayDate(today, offset), es);
  const { account, state, retry } = useSavedCampaign(id);

  if (state.status !== "ready" || !state.data) {
    const message =
      state.status === "loading"
        ? es ? "Cargando la campaña..." : "Loading the campaign..."
        : state.status === "signed-out"
          ? es ? "Inicia sesión para abrir esta campaña." : "Sign in to open this campaign."
          : state.status === "error"
            ? es ? "No se pudo leer la campaña guardada." : "Could not read the saved campaign."
            : es ? "Esta campaña no existe en tu espacio de trabajo." : "This campaign is not in your workspace.";
    return (
      <div className={hub.page}>
        <Link href="/app/brand/campaigns" className={styles.back}>
          <ArrowLeft size={15} aria-hidden="true" />
          <span>{es ? "Campañas" : "Campaigns"}</span>
        </Link>
        <div className={hub.empty} role="status">
          <strong>{message}</strong>
          {state.status === "error" && (
            <button type="button" className={hub.quietBtn} onClick={retry}>
              <RotateCcw size={14} aria-hidden="true" />
              {es ? "Reintentar" : "Try again"}
            </button>
          )}
          {state.status === "signed-out" && (
            <Link href="/login" className={hub.primaryBtn}>
              {es ? "Iniciar sesión" : "Sign in"}
            </Link>
          )}
          {state.status === "ready" && (
            <Link href="/app/brand/campaigns" className={hub.quietBtn}>
              {es ? "Ver campañas" : "See campaigns"}
            </Link>
          )}
        </div>
      </div>
    );
  }

  const c = state.data;
  const b = c.brief_json;
  const count = c.format === "canvas" ? 30 : (b.videoCount ?? 1);
  const weekly = c.weekly_payout_cents / 100;
  const created = new Intl.DateTimeFormat(es ? "es-MX" : "en-US", { dateStyle: "medium" }).format(new Date(c.created_at));

  let body: ReactNode;
  if (tab === "overview") {
    body = (
      <div className={styles.overview}>
        <section className={hub.card}>
          <div className={hub.cardHead}>
            <h2>{es ? "Siguiente paso" : "Next step"}</h2>
          </div>
          <NextStep
            title={es ? "Asigna un creador" : "Assign a creator"}
            detail={
              es
                ? "El brief está listo. En cuanto un creador lo acepte empieza la primera semana."
                : "The brief is ready. The first week starts as soon as a creator accepts it."
            }
            action={
              <button type="button" className={hub.primaryBtn} onClick={() => setTab("creators")}>
                {es ? "Asignar" : "Assign"}
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            }
          />
          <div className={styles.facts}>
            <div>
              <span>{es ? "Entregables" : "Deliverables"}</span>
              <strong>
                {count} {c.format === "canvas" ? (es ? "posts al mes" : "posts a month") : count === 1 ? "video" : "videos"}
              </strong>
            </div>
            <div>
              <span>{es ? "Hooks listos" : "Hooks ready"}</span>
              <strong>{b.hooks.length}</strong>
            </div>
            <div>
              <span>{es ? "Duración" : "Length"}</span>
              <strong>~{b.targetDurationSec}s</strong>
            </div>
          </div>
        </section>
        <div className={styles.side}>
          <section className={hub.card}>
            <span className={hub.overline}>{es ? "Pago semanal" : "Weekly payout"}</span>
            <strong className={styles.big}>{formatUsd(weeklyCost(weekly).total)}</strong>
            <span className={hub.muted} style={{ fontSize: "0.8rem" }}>
              {es ? `${formatUsd(weekly)} al creador + comisiones` : `${formatUsd(weekly)} to the creator + fees`}
            </span>
          </section>
        </div>
      </div>
    );
  } else if (tab === "brief") {
    body = <CampaignBrief brief={b} es={es} />;
  } else if (tab === "creators") {
    body = (
      <div className={styles.overview}>
        <AssignCreator account={account} campaign={c} />
        <section className={hub.card}>
          <div className={hub.cardHead}>
            <h2>{es ? "¿Buscas a alguien?" : "Looking for someone?"}</h2>
          </div>
          <p className={hub.muted} style={{ fontSize: "0.86rem" }}>
            {es
              ? "Mira los clips de creadores verificados e invítalos desde Creadores."
              : "Watch clips from vetted creators and invite them from Creators."}
          </p>
          <Link href="/app/brand/creators" className={hub.textLink}>
            {es ? "Ver creadores" : "Browse creators"} <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </section>
      </div>
    );
  } else if (tab === "content" || tab === "results") {
    body = (
      <div className={hub.empty}>
        <strong>
          {tab === "content"
            ? es ? "Aún no hay videos" : "No videos yet"
            : es ? "Aún no hay resultados" : "No results yet"}
        </strong>
        <p>
          {tab === "content"
            ? es ? "Las entregas aparecen aquí, de Grabando a Publicado, cuando el creador empiece." : "Deliveries show up here, from Filming to Published, once the creator starts."
            : es ? "Las vistas verificadas aparecen desde el primer video publicado." : "Verified views show up from the first published video."}
        </p>
        <button type="button" className={hub.quietBtn} onClick={() => setTab("creators")}>
          {es ? "Asignar un creador" : "Assign a creator"}
        </button>
      </div>
    );
  } else {
    body = (
      <PayoutsTab
        es={es}
        pay={weekly}
        day={day}
        note={es ? "El primer cobro llega cuando un creador acepta el brief." : "The first charge comes when a creator accepts the brief."}
      />
    );
  }

  return (
    <Frame
      es={es}
      title={c.title}
      chips={
        <>
          <span className={styles.savedChip}>{es ? "Brief listo" : "Brief ready"}</span>
          <FormatChip format={c.format} es={es} />
          <TierBadge tier={c.tier} />
        </>
      }
      meta={[
        c.product_url,
        es ? `Creada el ${created}` : `Created ${created}`,
        ...(account.kind === "demo" ? [es ? "Guardada en este navegador" : "Saved in this browser"] : []),
      ]}
      tab={tab}
      setTab={setTab}
    >
      {body}
    </Frame>
  );
}
