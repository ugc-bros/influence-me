"use client";

import { useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CircleDashed,
  Clock3,
  Plus,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  ACCEPTED_INVITES,
  DAY1,
  DAY7,
  DAY9,
  DEMO_CAMPAIGNS,
  DEMO_DELIVERABLES,
  CYCLE_DAY,
  campaignById,
  campaignProgress,
  formatUsd,
  formatViews,
  resultsFor,
  reviewQueue,
  statusOf,
  tx,
  updateBrandDemo,
  weekCharge,
  type DemoDeliverable,
} from "@/lib/brand-demo";
import { useLocale } from "@/lib/i18n";
import {
  dayDate,
  fmtDay,
  relativeDay,
  useBrandDemo,
  useToday,
} from "@/lib/use-brand-demo";
import { useSavedCampaigns } from "@/lib/use-saved-campaigns";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  subscribeWorkspaceProfile,
} from "@/lib/workspace-preview";
import { Face, PageHeader, creatorName } from "./bits";
import hub from "./hub.module.css";
import styles from "./home.module.css";

function useProfile() {
  return useSyncExternalStore(subscribeWorkspaceProfile, readWorkspaceProfile, () => DEFAULT_WORKSPACE_PROFILE);
}

export function BrandHome() {
  const [locale] = useLocale();
  const es = locale === "es";
  const profile = useProfile();
  const state = useBrandDemo();
  const today = useToday();
  const saved = useSavedCampaigns();
  const day = (offset: number) => fmtDay(dayDate(today, offset), es);

  const queue = reviewQueue(state);
  const invites = ACCEPTED_INVITES.filter((i) => !state.briefsSent.includes(i.creator));
  const charge = weekCharge(DAY1);
  const objectionOpen = !state.objection;
  const results = resultsFor();
  const waiting = DEMO_DELIVERABLES.filter((d) => {
    const s = statusOf(d, state);
    return s === "changes" || (s === "filming" && d.day <= 1);
  });

  function approve(d: DemoDeliverable) {
    updateBrandDemo((s) => ({ decisions: { ...s.decisions, [d.id]: { status: "approved" } } }));
    toast.success(
      es
        ? `Aprobado · ${creatorName(d.creator)} cobra ${formatUsd(d.payUsd)} el ${day(DAY9)}`
        : `Approved · ${creatorName(d.creator)} gets ${formatUsd(d.payUsd)} on ${day(DAY9)}`,
      {
        action: {
          label: es ? "Deshacer" : "Undo",
          onClick: () =>
            updateBrandDemo((s) => {
              const next = { ...s.decisions };
              delete next[d.id];
              return { decisions: next };
            }),
        },
      },
    );
  }

  function sendBrief(handle: string) {
    updateBrandDemo((s) => ({ briefsSent: [...s.briefsSent, handle] }));
    toast.success(es ? `Brief enviado a ${creatorName(handle)}` : `Brief sent to ${creatorName(handle)}`);
  }

  const taskCount = queue.length + invites.length + (objectionOpen ? 1 : 0);

  // Setup cards come from the onboarding answers, like Buffer's Home.
  const savedCount = saved.state.status === "ready" ? (saved.state.data?.length ?? 0) : 0;
  const setup = [
    {
      done: savedCount > 0,
      label: es ? "Lanza tu primera campaña" : "Launch your first campaign",
      detail: es
        ? `Tu plan: ${profile.plannedPostsPerMonth} posts al mes con ${profile.plannedCreators} creadores`
        : `Your plan: ${profile.plannedPostsPerMonth} posts a month with ${profile.plannedCreators} creators`,
      href: "/app/brand/campaigns/new",
    },
    {
      done: profile.invitedCreators.length > 0,
      label: es ? "Invita creadores" : "Invite creators",
      detail: es ? "Mira sus clips antes de invitar" : "Watch their clips before inviting",
      href: "/app/brand/creators",
    },
    {
      done: Object.keys(state.decisions).length > 0,
      label: es ? "Revisa tu primer video" : "Review your first video",
      detail: es ? "La IA marca cada requisito con su minuto" : "AI marks each requirement with its timestamp",
      href: "/app/brand/reviews",
    },
  ];
  const showSetup = !state.setupDismissed && setup.some((s) => !s.done);

  return (
    <div className={hub.page}>
      <PageHeader
        title={es ? `Hola, ${profile.brandName}` : `Hi, ${profile.brandName}`}
        meta={[
          taskCount === 0
            ? es ? "Todo al día" : "All caught up"
            : es ? `${taskCount} ${taskCount === 1 ? "cosa" : "cosas"} para hoy` : `${taskCount} ${taskCount === 1 ? "thing" : "things"} for today`,
          es ? `Semana: día ${CYCLE_DAY} de 9` : `Week: day ${CYCLE_DAY} of 9`,
        ]}
        actions={
          <Link href="/app/brand/campaigns/new" className={hub.primaryBtn}>
            <Plus size={16} strokeWidth={2.4} className={hub.limeAccent} aria-hidden="true" />
            <span>{es ? "Nueva campaña" : "New campaign"}</span>
          </Link>
        }
      />

      {showSetup && (
        <section className={styles.setup} aria-label={es ? "Primeros pasos" : "Getting started"}>
          <strong className={styles.setupTitle}>
            {es ? "Primeros pasos" : "Getting started"}
            <span>
              {setup.filter((s) => s.done).length}/{setup.length}
            </span>
          </strong>
          <ol className={styles.setupList}>
            {setup.map((s) => (
              <li key={s.label}>
                <Link href={s.href} className={s.done ? styles.setupDone : styles.setupItem} title={s.detail}>
                  <span className={styles.setupIcon} aria-hidden="true">
                    {s.done ? <Check size={12} strokeWidth={3} /> : <CircleDashed size={13} />}
                  </span>
                  <span>{s.label}</span>
                </Link>
              </li>
            ))}
          </ol>
          <button
            type="button"
            className={hub.iconBtn}
            onClick={() => updateBrandDemo({ setupDismissed: true })}
            aria-label={es ? "Ocultar primeros pasos" : "Hide getting started"}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </section>
      )}

      <div className={styles.grid}>
        <section className={hub.card} aria-label={es ? "Para hoy" : "For today"}>
          <div className={hub.cardHead}>
            <h2>{es ? "Para hoy" : "For today"}</h2>
            <span className={hub.muted} style={{ fontSize: "0.8rem" }}>
              {es ? "Cada fila tiene su acción" : "Every row has its action"}
            </span>
          </div>

          {taskCount === 0 ? (
            <div className={hub.empty}>
              <strong>{es ? "Todo al día" : "All caught up"}</strong>
              <p>
                {es
                  ? "Te avisamos aquí cuando llegue el siguiente video o se abra una ventana de pago."
                  : "We'll show the next video or payment window here as soon as it arrives."}
              </p>
            </div>
          ) : (
            <ul className={styles.tasks}>
              {queue.map((d) => {
                const checks = d.review?.checks ?? [];
                const passed = checks.filter((c) => c.passed).length;
                const ready = passed === checks.length;
                const campaign = campaignById(d.campaignId);
                return (
                  <li key={d.id} className={styles.task}>
                    <Image src={d.thumb} alt="" width={44} height={56} className={styles.taskThumb} />
                    <div className={styles.taskText}>
                      <strong>
                        {es
                          ? `${creatorName(d.creator)} entregó ${d.version && d.version > 1 ? `la V${d.version}` : "su primer borrador"}`
                          : `${creatorName(d.creator)} sent ${d.version && d.version > 1 ? `V${d.version}` : "a first draft"}`}
                      </strong>
                      <span>
                        {campaign && tx(campaign.title, es)} · {tx(d.title, es)}
                      </span>
                      <span className={ready ? styles.okText : styles.warnText}>
                        {ready
                          ? es ? `${passed} de ${checks.length} requisitos cumplidos` : `${passed} of ${checks.length} requirements met`
                          : es ? `Faltan ${checks.length - passed} de ${checks.length} requisitos` : `${checks.length - passed} of ${checks.length} requirements missing`}
                      </span>
                    </div>
                    <div className={styles.taskActions}>
                      {ready ? (
                        <>
                          <Link href={`/app/brand/reviews#${d.id}`} className={hub.textLink}>
                            {es ? "Ver" : "Watch"}
                          </Link>
                          <button type="button" className={hub.primaryBtn} onClick={() => approve(d)}>
                            <Check size={15} strokeWidth={2.6} aria-hidden="true" />
                            <span>{es ? "Aprobar" : "Approve"}</span>
                          </button>
                        </>
                      ) : (
                        <Link href={`/app/brand/reviews#${d.id}`} className={hub.quietBtn}>
                          <span>{es ? "Revisar" : "Review"}</span>
                          <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  </li>
                );
              })}

              {invites.map((invite) => {
                const campaign = campaignById(invite.campaignId);
                return (
                  <li key={invite.creator} className={styles.task}>
                    <Face handle={invite.creator} size={44} />
                    <div className={styles.taskText}>
                      <strong>
                        {es
                          ? `${creatorName(invite.creator)} aceptó tu invitación`
                          : `${creatorName(invite.creator)} accepted your invite`}
                      </strong>
                      <span>
                        {campaign && tx(campaign.title, es)} · {es ? "falta enviarle el brief" : "the brief hasn't been sent"}
                      </span>
                    </div>
                    <div className={styles.taskActions}>
                      <button type="button" className={hub.quietBtn} onClick={() => sendBrief(invite.creator)}>
                        <Send size={14} aria-hidden="true" />
                        <span>{es ? "Enviar brief" : "Send brief"}</span>
                      </button>
                    </div>
                  </li>
                );
              })}

              {objectionOpen && (
                <li className={styles.task}>
                  <span className={styles.taskIcon} aria-hidden="true">
                    <Clock3 size={20} />
                  </span>
                  <div className={styles.taskText}>
                    <strong>
                      {es ? "Puedes objetar la semana hasta mañana" : "You can object to this week until tomorrow"}
                    </strong>
                    <span>
                      {es
                        ? `${formatUsd(charge.total)} cobrados el ${day(DAY1)} · se liberan solos el ${day(DAY9)}`
                        : `${formatUsd(charge.total)} charged ${day(DAY1)} · released automatically ${day(DAY9)}`}
                    </span>
                  </div>
                  <div className={styles.taskActions}>
                    <Link href="/app/brand/payouts" className={hub.quietBtn}>
                      <span>{es ? "Ver semana" : "See week"}</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </div>
                </li>
              )}
            </ul>
          )}

          {waiting.length > 0 && (
            <div className={styles.waiting}>
              <span className={hub.overline}>{es ? "Esperando a otros" : "Waiting on others"}</span>
              {waiting.map((d) => (
                <div key={d.id} className={styles.waitRow}>
                  <Face handle={d.creator} size={24} />
                  <span>
                    {statusOf(d, state) === "changes"
                      ? es
                        ? `${creatorName(d.creator)} prepara una nueva versión de ${tx(d.title, es)}`
                        : `${creatorName(d.creator)} is preparing a new version of ${tx(d.title, es)}`
                      : es
                        ? `${creatorName(d.creator)} entrega ${tx(d.title, es)} ${relativeDay(d.day, es, today)}`
                        : `${creatorName(d.creator)} delivers ${tx(d.title, es)} ${relativeDay(d.day, es, today)}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className={styles.rail}>
          <section className={hub.card} aria-label={es ? "Esta semana" : "This week"}>
            <div className={hub.cardHead}>
              <h2>{es ? "Esta semana" : "This week"}</h2>
              <span className={styles.protected}>
                <ShieldCheck size={14} aria-hidden="true" />
                {formatUsd(charge.total)}
              </span>
            </div>
            <ol className={styles.cycle}>
              <li className={styles.cycleDone}>
                <span aria-hidden="true"><Check size={12} strokeWidth={3} /></span>
                <div>
                  <strong>{es ? `Día 1 · ${day(DAY1)}` : `Day 1 · ${day(DAY1)}`}</strong>
                  <span>{es ? "Cobrado a tu tarjeta" : "Charged to your card"}</span>
                </div>
              </li>
              <li className={styles.cycleDone}>
                <span aria-hidden="true"><Check size={12} strokeWidth={3} /></span>
                <div>
                  <strong>{es ? `Día 7 · ${day(DAY7)}` : `Day 7 · ${day(DAY7)}`}</strong>
                  <span>{es ? "La IA revisó la semana" : "AI checked the week"}</span>
                </div>
              </li>
              <li className={styles.cycleNext}>
                <span aria-hidden="true">9</span>
                <div>
                  <strong>{es ? `Día 9 · ${day(DAY9)}` : `Day 9 · ${day(DAY9)}`}</strong>
                  <span>{es ? "Se libera a los creadores" : "Released to creators"}</span>
                </div>
              </li>
            </ol>
            <Link href="/app/brand/payouts" className={hub.textLink}>
              <span>{es ? "Ver pagos" : "Open payouts"}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </section>

          <section className={hub.card} aria-label={es ? "Resultados" : "Results"}>
            <div className={hub.cardHead}>
              <h2>{es ? "Últimos 30 días" : "Last 30 days"}</h2>
            </div>
            <div className={styles.result}>
              <strong>{formatViews(results.views)}</strong>
              <span>{es ? "vistas verificadas" : "verified views"}</span>
            </div>
            {results.delta !== null && (
              <span className={styles.delta}>
                {results.delta >= 0 ? "+" : ""}
                {results.delta}% {es ? "contra los 30 días anteriores" : "vs the previous 30 days"}
              </span>
            )}
            <Link href="/app/brand/results" className={hub.textLink}>
              <span>{es ? "Ver resultados" : "See results"}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </section>
        </div>
      </div>

      <section className={hub.card} aria-label={es ? "Campañas" : "Campaigns"}>
        <div className={hub.cardHead}>
          <h2>{es ? "Campañas" : "Campaigns"}</h2>
          <Link href="/app/brand/campaigns" className={hub.textLink}>
            <span>{es ? "Todas" : "All campaigns"}</span>
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
        <ul className={styles.campaigns}>
          {DEMO_CAMPAIGNS.map((c) => {
            const progress = campaignProgress(c, state);
            const pct = Math.round((progress.done / progress.total) * 100);
            return (
              <li key={c.id}>
                <Link href={`/app/brand/campaigns/${c.id}`} className={styles.campaign}>
                  <Image src={c.thumb} alt="" width={40} height={40} className={styles.campaignThumb} />
                  <span className={styles.campaignName}>
                    <strong>{tx(c.title, es)}</strong>
                    <span>
                      {c.format === "canvas" ? "Canvas" : "Classic UGC"} · {c.creators.map(creatorName).join(", ")}
                    </span>
                  </span>
                  <span className={styles.campaignBar} aria-hidden="true">
                    <i style={{ width: `${pct}%` }} />
                  </span>
                  <span className={styles.campaignCount}>
                    {c.format === "canvas"
                      ? es ? `${progress.done} de ${progress.total} publicados` : `${progress.done} of ${progress.total} posted`
                      : es ? `${progress.done} de ${progress.total} aprobados` : `${progress.done} of ${progress.total} approved`}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <p className={hub.sampleNote}>
        {es ? "Datos de ejemplo de Orbit Notes." : "Sample data for Orbit Notes."}
      </p>
    </div>
  );
}
