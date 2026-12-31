"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, RefreshCw } from "lucide-react";
import { callApi } from "@/lib/api-client";
import { BUSINESS_TIME_ZONE, canvasWeeks, currentWeekId, isLate, type CanvasPeriod, type CanvasWeek } from "@/lib/canvas-deliverables";
import type { Contract, Party } from "@/lib/contract-view";
import type { DeliverableRow } from "@/lib/deliverable-client";
import { reasonLabel } from "@/lib/objection-view";
import type { PublicationPlatform } from "@/lib/publication-link";
import type { Text } from "@/lib/creator-onboarding";
import { useLocale } from "@/lib/i18n";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import hub from "./brand/hub.module.css";
import shared from "./ContractDeliverables.module.css";
import styles from "./CanvasDeliverables.module.css";
import { RecordPublication } from "./RecordPublication";

const failed = () => ({ data: undefined, code: "internal" });

type CanvasData = { deliverables: DeliverableRow[]; periods: CanvasPeriod[] };

type CanvasStatus = "pending" | "submitted" | "missed" | "excused";

const statusLabels: Record<CanvasStatus, Text> = {
  pending: ["To publish", "Por publicar"],
  submitted: ["Published", "Publicada"],
  missed: ["Missed", "Incumplida"],
  excused: ["Excused", "Justificada"],
};

const statusChips: Record<CanvasStatus, string> = {
  pending: hub.chip_scheduled,
  submitted: hub.chip_published,
  missed: hub.chip_changes,
  excused: hub.chip_planned,
};

const validationLabels: Record<NonNullable<DeliverableRow["validation"]>, Text> = {
  valid: ["Validated", "Validada"],
  invalid: ["Invalid", "Inválida"],
};

const platformNames: Record<PublicationPlatform, string> = {
  tiktok: "TikTok",
  instagram: "Instagram",
  youtube: "YouTube",
};

function statusOf(deliverable: DeliverableRow, late: boolean): { label: Text; chip: string } {
  if (deliverable.status === "pending") {
    return late
      ? { label: ["Late", "Atrasada"], chip: hub.chip_changes }
      : { label: statusLabels.pending, chip: statusChips.pending };
  }
  if (deliverable.status === "submitted" || deliverable.status === "missed" || deliverable.status === "excused") {
    const status: CanvasStatus = deliverable.status;
    return { label: statusLabels[status], chip: statusChips[status] };
  }
  // Canvas does not use the other statuses; show what the API sent rather than invent one.
  return { label: [deliverable.status, deliverable.status], chip: hub.chip_planned };
}

const dayOf = (day: string, es: boolean) =>
  new Intl.DateTimeFormat(es ? "es-MX" : "en-US", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(day));

const instantDay = (iso: string, es: boolean) =>
  new Intl.DateTimeFormat(es ? "es-MX" : "en-US", {
    dateStyle: "medium",
    timeZone: BUSINESS_TIME_ZONE,
  }).format(new Date(iso));

function isHttps(url: string) {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

/** The Canvas Deliverables of a Contract, grouped by their week Period. */
export function CanvasDeliverables({ contract, party }: { contract: Contract; party: Party }) {
  const es = useLocale()[0] === "es";
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["contract-canvas-deliverables", contract.id],
    queryFn: async (): Promise<{ data?: CanvasData; code?: string }> => {
      const [deliverables, periods] = await Promise.all([
        callApi<{ deliverables: DeliverableRow[] }>(`/api/v1/contracts/${contract.id}/deliverables`).catch(failed),
        callApi<{ periods: CanvasPeriod[] }>(`/api/v1/contracts/${contract.id}/periods`).catch(failed),
      ]);
      if (!deliverables.data) return { code: deliverables.code };
      if (!periods.data) return { code: periods.code };
      return { data: { deliverables: deliverables.data.deliverables, periods: periods.data.periods } };
    },
    staleTime: 0,
    gcTime: 0,
  });

  const list = data?.data;
  const code = isFetching ? undefined : data?.code;
  const now = new Date();
  const weeks = list ? canvasWeeks({ periods: list.periods, deliverables: list.deliverables, now }) : [];
  const openId = list ? currentWeekId(weeks, contract, now) : null;

  return (
    <section className={shared.section} aria-label={es ? "Entregables" : "Deliverables"}>
      <div className={shared.sectionHead}>
        <div>
          <h3 className={shared.overline}>{es ? "Entregables" : "Deliverables"}</h3>
          <p className={shared.intro}>
            {party === "creator"
              ? es
                ? "Registra la Publicación de cada Entrega y sigue las semanas de tu Contrato."
                : "Record each Deliverable's Publication and follow the weeks of your Contract."
              : es
                ? "Sigue las Publicaciones de la Creadora semana por semana."
                : "Follow the Creator's Publications week by week."}
          </p>
        </div>
        <button
          type="button"
          className={shared.refresh}
          onClick={() => void refetch()}
          aria-label={es ? "Actualizar Entregables" : "Refresh Deliverables"}
          disabled={isFetching}
        >
          <RefreshCw size={14} aria-hidden="true" className={isFetching ? shared.spin : undefined} />
        </button>
      </div>

      {!list ? (
        <div className={shared.loading}>
          <p role={code ? "alert" : "status"}>
            {code
              ? es ? "No pudimos cargar los Entregables." : "We could not load the Deliverables."
              : es ? "Cargando Entregables..." : "Loading Deliverables..."}
          </p>
          {!isFetching && (
            <button type="button" className={hub.textLink} onClick={() => void refetch()}>
              {es ? "Reintentar" : "Try again"}
            </button>
          )}
        </div>
      ) : weeks.length === 0 ? (
        <p className={shared.note}>
          {es ? "Este Contrato todavía no tiene Entregables." : "This Contract has no Deliverables yet."}
        </p>
      ) : (
        <div className={styles.weeks}>
          {weeks.map((week) => (
            <Week
              key={week.id}
              week={week}
              contract={contract}
              party={party}
              es={es}
              now={now}
              openId={openId}
              onChanged={() => refetch()}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function Week({
  week,
  contract,
  party,
  es,
  now,
  openId,
  onChanged,
}: {
  week: CanvasWeek;
  contract: Contract;
  party: Party;
  es: boolean;
  now: Date;
  openId: string | null;
  onChanged: () => Promise<unknown>;
}) {
  // Local state keeps what the user opened through a refetch.
  const [open, setOpen] = useState(week.id === openId);
  return (
    <details
      className={styles.week}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className={styles.summary}>
        <ChevronRight size={16} className={styles.chevron} aria-hidden="true" />
        <span className={styles.summaryMain}>
          <span className={styles.weekTitle}>
            {es ? `Semana ${week.sequence}` : `Week ${week.sequence}`}
            <span className={styles.weekDates}>
              <time dateTime={week.starts_on}>{dayOf(week.starts_on, es)}</time>
              {" – "}
              <time dateTime={week.ends_on}>{dayOf(week.ends_on, es)}</time>
            </span>
          </span>
          <span className={styles.summaryMeta}>
            <span>
              {es
                ? `${week.published} de ${week.total} publicadas`
                : `${week.published} of ${week.total} published`}
            </span>
            {week.late > 0 && (
              <span className={styles.lateCount}>
                {es
                  ? week.late === 1 ? "1 atrasada" : `${week.late} atrasadas`
                  : `${week.late} late`}
              </span>
            )}
          </span>
        </span>
      </summary>
      <ol className={styles.deliverables}>
        {week.deliverables.map((deliverable) => (
          <DeliverableItem
            key={deliverable.id}
            deliverable={deliverable}
            contract={contract}
            party={party}
            es={es}
            now={now}
            onChanged={onChanged}
          />
        ))}
      </ol>
    </details>
  );
}

function DeliverableItem({
  deliverable,
  contract,
  party,
  es,
  now,
  onChanged,
}: {
  deliverable: DeliverableRow;
  contract: Contract;
  party: Party;
  es: boolean;
  now: Date;
  onChanged: () => Promise<unknown>;
}) {
  const status = statusOf(deliverable, isLate(deliverable, now));
  const canRecord = party === "creator" && contract.status === "active" && deliverable.status === "pending";
  return (
    <li className={shared.card}>
      <div className={shared.cardHead}>
        <div className={styles.itemHead}>
          <p className={shared.overline}>
            {es ? `Entrega ${deliverable.sequence}` : `Deliverable ${deliverable.sequence}`}
          </p>
          <p className={shared.due}>
            {es ? "Vence " : "Due "}
            <time dateTime={deliverable.due_at}>{instantDay(deliverable.due_at, es)}</time>
          </p>
        </div>
        <span className={`${hub.chip} ${status.chip}`}>{status.label[es ? 1 : 0]}</span>
      </div>
      <PublicationInfo deliverable={deliverable} es={es} />
      {deliverable.validation && (
        <p className={shared.note}>{validationLabels[deliverable.validation][es ? 1 : 0]}</p>
      )}
      {deliverable.invalid_reason && (
        <p className={shared.note}>
          {es ? "Motivo: " : "Reason: "}
          {reasonLabel(deliverable.invalid_reason, es)}
        </p>
      )}
      {canRecord && <RecordPublication deliverable={deliverable} contract={contract} onSaved={onChanged} />}
    </li>
  );
}

function PublicationInfo({ deliverable, es }: { deliverable: DeliverableRow; es: boolean }) {
  const publication = deliverable.publication;
  if (!publication) return null;
  const network = platformNames[publication.platform] ?? publication.platform;
  const published = instantDay(publication.published_at, es);
  const content = (
    <>
      <PlatformMark platform={publication.platform} size={14} />
      <span>
        {network} · <time dateTime={publication.published_at}>{published}</time>
      </span>
    </>
  );
  if (!isHttps(publication.url)) {
    return <p className={styles.publication}>{content}</p>;
  }
  return (
    <p className={styles.publication}>
      <a
        className={`${hub.textLink} ${styles.publicationLink}`}
        href={publication.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={es
          ? `Abrir publicación de la Entrega ${deliverable.sequence} en ${network}, publicada el ${published} (se abre en una pestaña nueva)`
          : `Open publication of Deliverable ${deliverable.sequence} on ${network}, published ${published} (opens in a new tab)`}
      >
        {content}
      </a>
    </p>
  );
}
