"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChartColumn, Clapperboard, Sparkles } from "lucide-react";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import {
  DEMO_CAMPAIGNS,
  RESULTS_WINDOW,
  campaignById,
  deliverablesOf,
  formatUsd,
  formatViews,
  resultsFor,
  statusOf,
  tx,
} from "@/lib/brand-demo";
import { dayDate, fmtDay, useBrandDemo, useToday } from "@/lib/use-brand-demo";
import { StatusChip, creatorName } from "./bits";
import hub from "./hub.module.css";
import styles from "./results.module.css";

const NETWORK_LABEL = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" } as const;
// Validated categorical order (blue, orange, aqua) on the white card surface.
const NETWORK_COLOR = { tiktok: "#2948e8", instagram: "#f47230", youtube: "#00b894" } as const;

// Clean round ticks: about four steps of 1, 2, 2.5 or 5 times a power of ten.
function niceTicks(value: number) {
  if (value <= 0) return [0, 1];
  const raw = value / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw;
  const top = Math.ceil(value / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
}

export function ResultsPanel({ campaignId, es }: { campaignId?: string; es: boolean }) {
  const today = useToday();
  const r = resultsFor(campaignId);
  const day = (offset: number) => fmtDay(dayDate(today, offset), es);

  if (r.views === 0) {
    return <NoResultsYet campaignId={campaignId} es={es} />;
  }

  const ticks = niceTicks(Math.max(...r.weeks.map((w) => w.views)));
  const max = ticks[ticks.length - 1];
  const shareTotal = r.networks.reduce((n, x) => n + x.views, 0);
  const shares = r.networks.map((n) => ({ ...n, pct: shareTotal ? Math.round((n.views / shareTotal) * 100) : 0 }));
  const lead = [...shares].sort((a, b) => b.views - a.views)[0];
  const topCampaign = [...r.byCampaign].sort((a, b) => b.views - a.views)[0];
  const topCampaignPct = Math.round((topCampaign.views / r.views) * 100);
  const best = r.top[0];

  const summary: string[] = [];
  if (!campaignId && r.byCampaign.length > 1) {
    const c = campaignById(topCampaign.id);
    if (c) {
      summary.push(
        es
          ? `${tx(c.title, es)} trae el ${topCampaignPct} % de las vistas: publicar a diario suma.`
          : `${tx(c.title, es)} brings ${topCampaignPct}% of views: posting daily compounds.`,
      );
    }
  }
  if (best) {
    summary.push(
      es
        ? `El mejor video es “${tx(best.title, es)}” de ${creatorName(best.creator)} con ${formatViews(best.views ?? 0)} vistas.`
        : `The top video is “${tx(best.title, es)}” by ${creatorName(best.creator)} with ${formatViews(best.views ?? 0)} views.`,
    );
  }
  summary.push(
    es
      ? `${NETWORK_LABEL[lead.platform]} lidera con el ${lead.pct} % de las vistas.`
      : `${NETWORK_LABEL[lead.platform]} leads with ${lead.pct}% of views.`,
  );

  return (
    <div className={styles.panel}>
      <section className={styles.stats} aria-label={es ? "Resumen" : "Summary"}>
        <div className={styles.hero}>
          <span className={styles.statLabel}>
            {es ? `Vistas verificadas · últimos ${RESULTS_WINDOW} días` : `Verified views · last ${RESULTS_WINDOW} days`}
          </span>
          <span className={styles.heroLine}>
            <strong className={styles.heroValue}>{formatViews(r.views)}</strong>
            <span className={r.delta !== null && r.delta < 0 ? styles.deltaDown : styles.deltaUp}>
              {r.delta === null
                ? es ? "Primer periodo" : "First period"
                : `${r.delta >= 0 ? "+" : "−"}${Math.abs(r.delta)}% ${es ? `vs ${RESULTS_WINDOW} días antes` : `vs prior ${RESULTS_WINDOW} days`}`}
            </span>
          </span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statLabel}>{es ? "Videos publicados" : "Videos published"}</span>
          <strong>{r.posts}</strong>
        </div>
        <div className={styles.stat}>
          <span className={styles.statLabel}>{es ? "Inversión total" : "Total spend"}</span>
          <strong>{formatUsd(r.spend)}</strong>
        </div>
        <div className={styles.stat}>
          <span className={styles.statLabel}>{es ? "Costo por 1K vistas" : "Cost per 1K views"}</span>
          <strong>{r.costPer1k !== null ? formatUsd(r.costPer1k) : es ? "Sin datos" : "No data"}</strong>
        </div>
      </section>

      <div className={styles.row}>
        <section className={`${hub.card} ${styles.chartCard}`} aria-label={es ? "Vistas por semana" : "Views per week"}>
          <div className={hub.cardHead}>
            <h2>{es ? "Vistas por semana" : "Views per week"}</h2>
            <span className={styles.legend}>
              <span>
                <i className={styles.swatchPrev} aria-hidden="true" />
                {es ? `${RESULTS_WINDOW} días anteriores` : `Previous ${RESULTS_WINDOW} days`}
              </span>
              <span>
                <i className={styles.swatchNow} aria-hidden="true" />
                {es ? `Últimos ${RESULTS_WINDOW} días` : `Last ${RESULTS_WINDOW} days`}
              </span>
            </span>
          </div>
          <div className={styles.chart}>
            <div className={styles.axis} aria-hidden="true">
              {[...ticks].reverse().map((t) => (
                <span key={t}>{formatViews(t)}</span>
              ))}
            </div>
            <div className={styles.plot}>
              {ticks.map((t) => (
                <i key={t} className={styles.grid} style={{ bottom: `${(t / max) * 100}%` }} aria-hidden="true" />
              ))}
              {r.weeks.map((w, i) => {
                const last = i === r.weeks.length - 1;
                const label = `${day(w.from)} – ${day(w.to)}`;
                return (
                  <div
                    key={w.from}
                    className={styles.col}
                    tabIndex={0}
                    aria-label={`${label}: ${w.views.toLocaleString("en-US")} ${es ? "vistas" : "views"}`}
                  >
                    <span
                      className={w.current ? styles.barNow : styles.barPrev}
                      style={{ height: `${(w.views / max) * 100}%`, animationDelay: `${i * 45}ms` }}
                    >
                      {last && <b className={styles.cap}>{formatViews(w.views)}</b>}
                    </span>
                    <span className={styles.tip} role="tooltip">
                      <strong>{w.views.toLocaleString("en-US")}</strong>
                      <span>{label}</span>
                    </span>
                  </div>
                );
              })}
            </div>
            <div className={styles.xAxis} aria-hidden="true">
              {r.weeks.map((w) => (
                <span key={w.from}>{day(w.from)}</span>
              ))}
            </div>
          </div>
          <table className={styles.srOnly}>
            <caption>{es ? "Vistas por semana" : "Views per week"}</caption>
            <thead>
              <tr>
                <th>{es ? "Semana" : "Week"}</th>
                <th>{es ? "Vistas" : "Views"}</th>
              </tr>
            </thead>
            <tbody>
              {r.weeks.map((w) => (
                <tr key={w.from}>
                  <td>{`${day(w.from)} – ${day(w.to)}`}</td>
                  <td>{w.views}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className={styles.insight}>
            <span className={styles.insightHead}>
              <Sparkles size={14} aria-hidden="true" />
              {es ? "Lo que dicen los datos" : "What the data says"}
              <em>{es ? "resumen de muestra" : "sample summary"}</em>
            </span>
            <ul>
              {summary.slice(0, 2).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </section>

        <div className={styles.side}>
          <section className={hub.card} aria-label={es ? "Vistas por red" : "Views by network"}>
            <div className={hub.cardHead}>
              <h2>{es ? "Vistas por red" : "Views by network"}</h2>
            </div>
            <div
              className={styles.segments}
              role="img"
              aria-label={shares.map((s) => `${NETWORK_LABEL[s.platform]} ${s.pct}%`).join(", ")}
            >
              {shares
                .filter((s) => s.views > 0)
                .map((s) => (
                  <span
                    key={s.platform}
                    style={{ flexGrow: s.views, background: NETWORK_COLOR[s.platform] }}
                    title={`${NETWORK_LABEL[s.platform]}: ${s.views.toLocaleString("en-US")}`}
                  >
                    {s.pct >= 12 ? `${s.pct}%` : ""}
                  </span>
                ))}
            </div>
            <ul className={styles.networkList}>
              {shares.map((s) => (
                <li key={s.platform}>
                  <i style={{ background: NETWORK_COLOR[s.platform] }} aria-hidden="true" />
                  <PlatformMark platform={s.platform} size={14} />
                  <span>{NETWORK_LABEL[s.platform]}</span>
                  <strong>{formatViews(s.views)}</strong>
                </li>
              ))}
            </ul>
          </section>

          <section className={hub.card} aria-label={es ? "Mejores videos" : "Top videos"}>
            <div className={hub.cardHead}>
              <h2>{es ? "Mejores videos" : "Top videos"}</h2>
            </div>
            <ol className={styles.top}>
              {r.top.slice(0, 3).map((d, i) => (
                <li key={d.id}>
                  <span className={styles.rank}>{i + 1}</span>
                  <Image src={d.thumb} alt="" width={34} height={44} className={styles.topThumb} />
                  <span className={styles.topText}>
                    <strong>{tx(d.title, es)}</strong>
                    <span>
                      {creatorName(d.creator)} · {day(d.day)}
                    </span>
                  </span>
                  <PlatformMark platform={d.platform} size={14} />
                  <strong className={styles.topViews}>{formatViews(d.views ?? 0)}</strong>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}

// Before the first video goes live: what's on the way and what's waiting on you.
function NoResultsYet({ campaignId, es }: { campaignId?: string; es: boolean }) {
  const state = useBrandDemo();
  const today = useToday();
  const list = campaignId ? deliverablesOf(campaignId) : [];
  const items = list.map((d) => ({ d, status: statusOf(d, state) }));
  const upcoming = items.filter((x) => x.status === "scheduled" || x.status === "approved").sort((a, b) => a.d.day - b.d.day)[0];
  const inReview = items.find((x) => x.status === "review");
  const first = upcoming ?? [...items].sort((a, b) => a.d.day - b.d.day).find((x) => x.d.day > 0);

  return (
    <section className={`${styles.empty} ${items.length > 0 ? styles.emptySplit : ""}`}>
      <div className={styles.emptyIntro}>
        <span className={styles.emptyIcon} aria-hidden="true">
          <ChartColumn size={22} />
        </span>
        <strong>{es ? "Aún no hay videos publicados" : "No published videos yet"}</strong>
        <p>
          {es
            ? "Las vistas verificadas aparecen aquí desde el primer video publicado."
            : "Verified views show up here from the first published video."}
          {first &&
            (es
              ? ` El primero está planeado para el ${fmtDay(dayDate(today, first.d.day), es)}.`
              : ` The first one is planned for ${fmtDay(dayDate(today, first.d.day), es)}.`)}
        </p>
        {inReview && (
          <Link href={`/app/brand/reviews#${inReview.d.id}`} className={hub.primaryBtn}>
            {es
              ? `Revisar la V${inReview.d.version ?? 1} de ${creatorName(inReview.d.creator)}`
              : `Review ${creatorName(inReview.d.creator)}'s V${inReview.d.version ?? 1}`}
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        )}
      </div>
      {items.length > 0 && (
        <ul className={styles.pipeline}>
          {items.map(({ d, status }) => (
            <li key={d.id}>
              {status === "planned" || status === "filming" ? (
                <span className={styles.pipeEmpty} aria-hidden="true">
                  <Clapperboard size={14} />
                </span>
              ) : (
                <Image src={d.thumb} alt="" width={30} height={40} className={styles.pipeThumb} />
              )}
              <span className={styles.pipeText}>
                <strong>{tx(d.title, es)}</strong>
                <span>
                  {creatorName(d.creator)} · {fmtDay(dayDate(today, d.day), es)}
                </span>
              </span>
              <StatusChip status={status} es={es} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function campaignFilterOptions(es: boolean) {
  return [
    { value: "all", label: es ? "Todas" : "All" },
    ...DEMO_CAMPAIGNS.map((c) => ({ value: c.id, label: tx(c.title, es) })),
  ];
}
