"use client";

import { useState, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Clapperboard, Eye } from "lucide-react";
import { SegmentedControl } from "@/components/ui";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import {
  DEMO_DELIVERABLES,
  formatViews,
  statusOf,
  tx,
  type DeliverableStatus,
  type DemoDeliverable,
} from "@/lib/brand-demo";
import { useLocale } from "@/lib/i18n";
import { dayDate, fmtDay, useBrandDemo, useToday } from "@/lib/use-brand-demo";
import { Face, PageHeader, creatorName, statusLabel } from "./bits";
import { campaignFilterOptions } from "./ResultsPanel";
import hub from "./hub.module.css";
import styles from "./calendar.module.css";

type View = "week" | "month";
type Item = { d: DemoDeliverable; status: DeliverableStatus };
// Four stages a brand cares about on a calendar, one colour each.
type Stage = "published" | "scheduled" | "review" | "filming";

const STAGE: Record<DeliverableStatus, Stage> = {
  planned: "filming",
  filming: "filming",
  review: "review",
  changes: "review",
  approved: "scheduled",
  scheduled: "scheduled",
  published: "published",
};
const TONE: Record<Stage, string> = {
  published: styles.tonePublished,
  scheduled: styles.toneScheduled,
  review: styles.toneReview,
  filming: styles.toneFilming,
};
const STAGES: Stage[] = ["published", "scheduled", "review", "filming"];
const DAY_MS = 86_400_000;

// A video in review opens the review; anything else opens its campaign's board.
const hrefOf = ({ d, status }: Item) =>
  STAGE[status] === "review" ? `/app/brand/reviews#${d.id}` : `/app/brand/campaigns/${d.campaignId}#content`;

export function BrandCalendar() {
  const [locale] = useLocale();
  const es = locale === "es";
  const state = useBrandDemo();
  const today = useToday();
  const [view, setView] = useState<View>("week");
  const [shift, setShift] = useState(0);
  const [campaign, setCampaign] = useState("all");
  const lang = es ? "es-MX" : "en-US";

  const items: Item[] = DEMO_DELIVERABLES.filter((d) => campaign === "all" || d.campaignId === campaign).map((d) => ({
    d,
    status: statusOf(d, state),
  }));
  const onDay = (offset: number) => items.filter((x) => x.d.day === offset);

  // Weeks start on Monday.
  const monday = -((today.getDay() + 6) % 7);
  let days: number[];
  let title: string;
  let firstOfMonth = 0;
  if (view === "week") {
    const start = monday + shift * 7;
    days = Array.from({ length: 7 }, (_, i) => start + i);
    title = `${fmtDay(dayDate(today, start), es)} – ${fmtDay(dayDate(today, start + 6), es)}`;
  } else {
    const first = new Date(today.getFullYear(), today.getMonth() + shift, 1);
    firstOfMonth = Math.round((first.getTime() - today.getTime()) / DAY_MS);
    const lead = (first.getDay() + 6) % 7;
    const length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    // Only the weeks the month touches, so each row gets more height.
    days = Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, i) => firstOfMonth - lead + i);
    title = first.toLocaleDateString(lang, { month: "long", year: "numeric" });
  }
  const month = dayDate(today, firstOfMonth).getMonth();
  const inRange = view === "week" ? days : days.filter((o) => dayDate(today, o).getMonth() === month);
  const counts = STAGES.map((stage) => ({
    stage,
    count: inRange.flatMap(onDay).filter((x) => STAGE[x.status] === stage).length,
  }));
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    dayDate(today, monday + i).toLocaleDateString(lang, { weekday: "short" }).replace(".", ""),
  );

  // From a month cell straight to the week that holds it.
  function openWeek(offset: number) {
    setView("week");
    setShift(Math.floor((offset - monday) / 7));
  }

  return (
    <div className={`${hub.page} ${styles.page}`}>
      <PageHeader
        title={es ? "Calendario" : "Calendar"}
        meta={[title, es ? "Cada video, de Grabando a Publicado" : "Every video, from Filming to Published"]}
        actions={
          <>
            <div className={styles.nav}>
              <button
                type="button"
                className={hub.iconBtn}
                onClick={() => setShift(shift - 1)}
                aria-label={view === "week" ? (es ? "Semana anterior" : "Previous week") : es ? "Mes anterior" : "Previous month"}
              >
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              <button type="button" className={hub.quietBtn} onClick={() => setShift(0)} disabled={shift === 0}>
                {es ? "Hoy" : "Today"}
              </button>
              <button
                type="button"
                className={hub.iconBtn}
                onClick={() => setShift(shift + 1)}
                aria-label={view === "week" ? (es ? "Semana siguiente" : "Next week") : es ? "Mes siguiente" : "Next month"}
              >
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
            <SegmentedControl
              label={es ? "Vista" : "View"}
              variant="studio"
              size="sm"
              value={view}
              onChange={(next) => {
                setView(next);
                setShift(0);
              }}
              options={[
                { value: "week" as const, label: es ? "Semana" : "Week" },
                { value: "month" as const, label: es ? "Mes" : "Month" },
              ]}
            />
          </>
        }
      />

      <div className={styles.toolbar}>
        <SegmentedControl
          label={es ? "Campaña" : "Campaign"}
          variant="studio"
          size="sm"
          value={campaign}
          onChange={setCampaign}
          options={campaignFilterOptions(es)}
        />
        <ul className={styles.legend} aria-label={view === "week" ? (es ? "Esta semana" : "This week") : es ? "Este mes" : "This month"}>
          {counts.map(({ stage, count }) => (
            <li key={stage} className={TONE[stage]}>
              <i aria-hidden="true" />
              <strong>{count}</strong>
              {statusLabel(stage, es)}
            </li>
          ))}
        </ul>
      </div>

      {view === "week" ? (
        <div key={`w${shift}${campaign}`} className={`${styles.week} ${hub.enter}`}>
          {days.map((offset) => {
            const date = dayDate(today, offset);
            const list = onDay(offset);
            return (
              <section
                key={offset}
                className={`${styles.day} ${offset === 0 ? styles.dayToday : ""}`}
                aria-label={fmtDay(date, es)}
              >
                <header className={styles.dayHead}>
                  <span>{date.toLocaleDateString(lang, { weekday: "short" }).replace(".", "")}</span>
                  <strong>{date.getDate()}</strong>
                </header>
                <div className={styles.dayList}>
                  {list.map((x) => (
                    <WeekCard key={x.d.id} item={x} es={es} />
                  ))}
                  {list.length === 0 && <p className={styles.free}>{es ? "Libre" : "Free"}</p>}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div
          key={`m${shift}${campaign}`}
          className={`${styles.month} ${hub.enter}`}
          style={{ "--rows": days.length / 7 } as CSSProperties}
        >
          {weekdays.map((w) => (
            <span key={w} className={styles.weekday}>
              {w}
            </span>
          ))}
          {days.map((offset) => {
            const date = dayDate(today, offset);
            const list = onDay(offset);
            const out = date.getMonth() !== month;
            const shown = list.slice(0, 3);
            const extra = list.length - shown.length;
            return (
              <div
                key={offset}
                className={`${styles.cell} ${out ? styles.cellOut : ""} ${offset === 0 ? styles.cellToday : ""}`}
              >
                <button
                  type="button"
                  className={styles.cellHit}
                  onClick={() => openWeek(offset)}
                  aria-label={`${fmtDay(date, es)} · ${list.length} ${list.length === 1 ? "video" : "videos"} · ${es ? "ver la semana" : "open the week"}`}
                />
                <span className={styles.cellDate} aria-hidden="true">
                  {date.getDate()}
                </span>
                {shown.length > 0 && (
                  <div className={styles.tiles}>
                    {shown.map((x, i) => (
                      <MonthTile
                        key={x.d.id}
                        item={x}
                        es={es}
                        more={i === shown.length - 1 ? extra : 0}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function WeekCard({ item, es }: { item: Item; es: boolean }) {
  const { d, status } = item;
  const stage = STAGE[status];
  return (
    <Link
      href={hrefOf(item)}
      className={`${styles.card} ${TONE[stage]}`}
      aria-label={`${tx(d.title, es)} · ${creatorName(d.creator)} · ${statusLabel(status, es)}`}
    >
      <span className={styles.media}>
        {stage === "filming" ? (
          <span className={styles.mediaEmpty}>
            <Clapperboard size={18} aria-hidden="true" />
          </span>
        ) : (
          <Image src={d.thumb} alt="" fill sizes="180px" className={styles.mediaImg} />
        )}
        <span className={styles.net}>
          <PlatformMark platform={d.platform} size={12} />
        </span>
        <span className={styles.face} title={creatorName(d.creator)}>
          <Face handle={d.creator} size={20} />
        </span>
        {stage === "published" && d.views ? (
          <span className={styles.views}>
            <Eye size={11} aria-hidden="true" />
            {formatViews(d.views)}
          </span>
        ) : null}
      </span>
      <strong className={styles.cardTitle}>{tx(d.title, es)}</strong>
      <span className={styles.cardMeta}>
        <i aria-hidden="true" />
        <span>{statusLabel(status, es)}</span>
      </span>
    </Link>
  );
}

// A month day is a mosaic: each video is a tile with its own preview.
function MonthTile({ item, es, more }: { item: Item; es: boolean; more: number }) {
  const { d, status } = item;
  const stage = STAGE[status];
  const label =
    stage === "published" && d.views ? formatViews(d.views) : statusLabel(status, es);
  return (
    <Link
      href={hrefOf(item)}
      className={`${styles.tile} ${TONE[stage]} ${stage === "filming" ? styles.tileEmpty : ""}`}
      title={`${tx(d.title, es)} · ${creatorName(d.creator)} · ${statusLabel(status, es)}`}
      aria-label={`${tx(d.title, es)} · ${creatorName(d.creator)} · ${statusLabel(status, es)}`}
    >
      {stage === "filming" ? (
        <Clapperboard size={16} aria-hidden="true" className={styles.tileIcon} />
      ) : (
        <Image src={d.thumb} alt="" fill sizes="160px" className={styles.tileImg} />
      )}
      <span className={styles.tileNet}>
        <PlatformMark platform={d.platform} size={10} />
      </span>
      <span className={styles.tileFoot}>
        <i aria-hidden="true" />
        {stage === "published" && <Eye size={11} aria-hidden="true" className={styles.tileEye} />}
        <span>{label}</span>
      </span>
      {more > 0 && <span className={styles.tileMore}>+{more}</span>}
    </Link>
  );
}
