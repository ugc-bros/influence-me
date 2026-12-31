"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Flag, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { Alert } from "@/components/ui";
import { callApi } from "@/lib/api-client";
import { pesos } from "@/lib/brand-onboarding";
import type { Party } from "@/lib/contract-view";
import type { Text } from "@/lib/creator-onboarding";
import type { DeliverableRow } from "@/lib/deliverable-client";
import { useLocale } from "@/lib/i18n";
import {
  descriptionLength,
  reasonsFor,
  type Objection,
  type ObjectionReason,
} from "@/lib/objections";
import {
  canObject,
  characters,
  objectionWindowOpen,
  objectableDeliverables,
  periodLabel,
  periodStatusLabels,
  reasonLabel,
  resultLabels,
  stateLabel,
  visiblePeriods,
  type ContractPeriod,
  type PeriodStatus,
} from "@/lib/objection-view";
import hub from "./brand/hub.module.css";
import shared from "./ContractDeliverables.module.css";
import styles from "./ContractPeriods.module.css";

const failed = () => ({ data: undefined, code: "internal" });

type PeriodData = { periods: ContractPeriod[]; deliverables: DeliverableRow[] };

const loadErrors: Record<string, Text> = {
  contract_not_found: ["We could not find this Contract.", "No encontramos este Contrato."],
  permission_required: ["Your role does not allow viewing this Contract.", "Tu rol no permite ver este Contrato."],
  unauthenticated: ["Sign in again to continue.", "Inicia sesión de nuevo para continuar."],
  terms_pending: ["Accept the terms of service to continue.", "Acepta los términos del servicio para continuar."],
  internal: ["Something failed on our side. Try again.", "Algo falló de nuestro lado. Inténtalo de nuevo."],
};

const formErrors: Record<string, Text> = {
  choose_deliverables: ["Choose at least one Deliverable.", "Elige al menos una Entrega."],
  choose_reason: ["Choose a reason.", "Elige un motivo."],
  description_short: [
    `Write at least ${descriptionLength.min} characters.`,
    `Escribe al menos ${descriptionLength.min} caracteres.`,
  ],
  description_long: [
    `Write at most ${descriptionLength.max} characters.`,
    `Escribe como máximo ${descriptionLength.max} caracteres.`,
  ],
  invalid_reason_code: [
    "That reason is not valid for this Period. Refresh and try again.",
    "Ese motivo no es válido para este Periodo. Actualiza e inténtalo de nuevo.",
  ],
  invalid_description: [
    `Describe what happened in ${descriptionLength.min} to ${descriptionLength.max} characters.`,
    `Describe qué pasó en ${descriptionLength.min} a ${descriptionLength.max} caracteres.`,
  ],
  invalid_deliverable_ids: [
    "Choose valid Deliverables of this Period. We refreshed the list.",
    "Elige Entregas válidas de este Periodo. Actualizamos la lista.",
  ],
  invalid_body: [
    "We could not read the form. Check it and try again.",
    "No pudimos leer el formulario. Revísalo e inténtalo de nuevo.",
  ],
  period_not_found: ["We could not find this Period.", "No encontramos este Periodo."],
  period_not_validated: [
    "This Period is not validated anymore. We refreshed the list.",
    "Este Periodo ya no está validado. Actualizamos la lista.",
  ],
  objection_window_closed: [
    "The window to object has closed. We refreshed the list.",
    "El plazo para objetar cerró. Actualizamos la lista.",
  ],
  period_already_objected: [
    "This Period already has an Objection. We refreshed the list.",
    "Este Periodo ya tiene una Objeción. Actualizamos la lista.",
  ],
  permission_required: [
    "Your role does not allow objecting to this Period.",
    "Tu rol no permite objetar este Periodo.",
  ],
  unauthenticated: ["Sign in again to continue.", "Inicia sesión de nuevo para continuar."],
  terms_pending: ["Accept the terms of service to continue.", "Acepta los términos del servicio para continuar."],
  internal: ["Something failed on our side. Try again.", "Algo falló de nuestro lado. Inténtalo de nuevo."],
};

const periodChips: Record<PeriodStatus, string> = {
  scheduled: hub.chip_scheduled,
  charge_failed: hub.chip_changes,
  funded: hub.chip_review,
  validated: hub.chip_approved,
  objected: hub.chip_review,
  settled: hub.chip_planned,
  cancelled: hub.chip_planned,
};

const objectionChips = {
  open: hub.chip_review,
  upheld: hub.chip_changes,
  rejected: hub.chip_planned,
} as const;

const platformNames: Record<string, string> = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" };

const dayOf = (day: string, es: boolean) =>
  new Date(day).toLocaleDateString(es ? "es-MX" : "en-US", { dateStyle: "medium", timeZone: "UTC" });

const instantOf = (value: string, es: boolean) =>
  new Date(value).toLocaleString(es ? "es-MX" : "en-US", { dateStyle: "medium", timeStyle: "short" });

const label = (text: Text, es: boolean) => text[es ? 1 : 0];

/** The Periods of a signed Contract and, when it is open, the Brand's way to object to one. */
export function ContractPeriods({ contract, party }: { contract: { id: string }; party: Party }) {
  const es = useLocale()[0] === "es";
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["contract-periods", contract.id],
    queryFn: async (): Promise<{ data?: PeriodData; code?: string }> => {
      const [periods, deliverables] = await Promise.all([
        callApi<{ periods: ContractPeriod[] }>(`/api/v1/contracts/${contract.id}/periods`).catch(failed),
        callApi<{ deliverables: DeliverableRow[] }>(`/api/v1/contracts/${contract.id}/deliverables`).catch(failed),
      ]);
      if (!periods.data) return { code: periods.code };
      if (!deliverables.data) return { code: deliverables.code };
      return { data: { periods: periods.data.periods, deliverables: deliverables.data.deliverables } };
    },
    staleTime: 0,
    gcTime: 0,
  });

  const list = data?.data;
  const code = isFetching ? undefined : data?.code;
  const periods = list ? visiblePeriods(list.periods) : [];
  const now = new Date();
  const titleId = useId();

  if (list && periods.length === 0) return null;

  return (
    <section className={shared.section} aria-labelledby={titleId}>
      <div className={shared.sectionHead}>
        <div>
          <h3 id={titleId} className={shared.overline}>{es ? "Periodos" : "Periods"}</h3>
          <p className={shared.intro}>
            {es
              ? "Los Periodos validados y las Objeciones, con su resultado."
              : "The validated Periods and their Objections, with their outcome."}
          </p>
        </div>
        <button
          type="button"
          className={shared.refresh}
          onClick={() => void refetch()}
          aria-label={es ? "Actualizar Periodos" : "Refresh Periods"}
          disabled={isFetching}
        >
          <RefreshCw size={14} aria-hidden="true" className={isFetching ? shared.spin : undefined} />
        </button>
      </div>
      {!list ? (
        <div className={shared.loading}>
          {code ? (
            <>
              <p role="alert" className={shared.note}>
                {(loadErrors[code] ?? loadErrors.internal)[es ? 1 : 0]}
              </p>
              <button type="button" className={hub.textLink} onClick={() => void refetch()}>
                {es ? "Reintentar" : "Try again"}
              </button>
            </>
          ) : (
            <p role="status" className={shared.note}>
              {es ? "Cargando Periodos..." : "Loading Periods..."}
            </p>
          )}
        </div>
      ) : (
        <div className={shared.list}>
          {periods.map((period) => (
            <PeriodCard
              key={period.id}
              period={period}
              deliverables={list.deliverables}
              party={party}
              es={es}
              now={now}
              onChanged={() => refetch()}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function PeriodCard({
  period,
  deliverables,
  party,
  es,
  now,
  onChanged,
}: {
  period: ContractPeriod;
  deliverables: DeliverableRow[];
  party: Party;
  es: boolean;
  now: Date;
  onChanged: () => Promise<unknown>;
}) {
  const [objecting, setObjecting] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const objection = period.objection;
  const open = party === "brand" && canObject(period, party, now);
  const closed = party === "brand" && period.status === "validated" && !objection && !objectionWindowOpen(period, now);

  useEffect(() => {
    if (objecting) {
      wasOpen.current = true;
      return;
    }
    if (wasOpen.current) {
      wasOpen.current = false;
      triggerRef.current?.focus();
    }
  }, [objecting]);

  return (
    <article className={shared.card}>
      <div className={shared.cardHead}>
        <div>
          <h4 className={styles.periodTitle}>{periodLabel(period.period_kind, period.sequence, es)}</h4>
          <p className={styles.dates}>
            <time dateTime={period.starts_on}>{dayOf(period.starts_on, es)}</time>
            {" – "}
            <time dateTime={period.ends_on}>{dayOf(period.ends_on, es)}</time>
          </p>
        </div>
        <span className={`${hub.chip} ${periodChips[period.status]}`}>
          {periodStatusLabels[period.status][es ? 1 : 0]}
        </span>
      </div>

      {period.validated_pay_cents === null ? objection?.status === "upheld" && (
        <p className={styles.recalc}>
          {es ? "El pago se está recalculando." : "The payment is being recalculated."}
        </p>
      ) : (
        <p className={styles.pay}>
          <span className={hub.muted}>{es ? "Pago validado" : "Validated pay"}</span>
          <strong>{pesos(period.validated_pay_cents, es ? 1 : 0)}</strong>
        </p>
      )}

      {open && period.objection_deadline && (
        <div className={styles.action}>
          <p className={styles.deadline}>
            {es ? "Puedes objetar hasta el " : "You can object until "}
            <time dateTime={period.objection_deadline}>{instantOf(period.objection_deadline, es)}</time>
          </p>
          <button
            ref={triggerRef}
            type="button"
            className={hub.primaryBtn}
            aria-haspopup="dialog"
            onClick={() => setObjecting(true)}
          >
            <Flag size={15} aria-hidden="true" />
            {es ? "Objetar con motivo" : "Object with a reason"}
          </button>
        </div>
      )}
      {closed && (
        <p className={styles.closed}>
          {es ? "El plazo para objetar cerró." : "The objection window has closed."}
        </p>
      )}

      {objection && (
        <section className={styles.objection} aria-label={es ? "Objeción" : "Objection"}>
          <div className={styles.objectionHead}>
            <h5 className={styles.objectionTitle}>{es ? "Objeción" : "Objection"}</h5>
            <span className={`${hub.chip} ${objectionChips[objection.status]}`}>
              {stateLabel(objection.status, es)}
            </span>
          </div>
          <dl className={styles.facts}>
            <div>
              <dt className={hub.overline}>{es ? "Motivo" : "Reason"}</dt>
              <dd>{reasonLabel(objection.reason_code, es)}</dd>
            </div>
            <div>
              <dt className={hub.overline}>{es ? "Descripción" : "Description"}</dt>
              <dd className="whitespace-pre-line break-words">{objection.description}</dd>
            </div>
            <div>
              <dt className={hub.overline}>{es ? "Resultado por Entrega" : "Outcome per Deliverable"}</dt>
              <dd>
                {objection.deliverables.length > 0 ? (
                  <ul className={styles.results}>
                    {objection.deliverables.map((row) => {
                      const deliverable = deliverables.find((item) => item.id === row.deliverable_id);
                      const name = deliverable
                        ? es ? `Entrega ${deliverable.sequence}` : `Deliverable ${deliverable.sequence}`
                        : row.deliverable_id.slice(0, 8);
                      const result = row.upheld === null
                        ? resultLabels.pending
                        : row.upheld ? resultLabels.upheld : resultLabels.rejected;
                      return (
                        <li key={row.deliverable_id}>
                          <span>{name}</span>
                          <strong>{label(result, es)}</strong>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <span className={hub.muted}>—</span>
                )}
              </dd>
            </div>
            {objection.resolution_note && (
              <div>
                <dt className={hub.overline}>{es ? "Nota de resolución" : "Resolution note"}</dt>
                <dd className="whitespace-pre-line break-words">{objection.resolution_note}</dd>
              </div>
            )}
          </dl>
        </section>
      )}

      {objecting && (
        <ObjectionDialog
          period={period}
          options={objectableDeliverables(period, deliverables)}
          es={es}
          onClose={() => setObjecting(false)}
          onChanged={onChanged}
        />
      )}
    </article>
  );
}

function ObjectionDialog({
  period,
  options,
  es,
  onClose,
  onChanged,
}: {
  period: ContractPeriod;
  options: DeliverableRow[];
  es: boolean;
  onClose: () => void;
  onChanged: () => Promise<unknown>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const id = useId();
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;
  const reasonName = `${id}-reason`;
  const [picked, setPicked] = useState<string[]>([]);
  const [reason, setReason] = useState<ObjectionReason | "">("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("input, textarea, select")?.focus();
  }, []);

  function localProblem() {
    if (picked.length === 0) return "choose_deliverables";
    if (!reason) return "choose_reason";
    const length = characters(description);
    if (length < descriptionLength.min) return "description_short";
    if (length > descriptionLength.max) return "description_long";
    return null;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const problem = localProblem();
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setBusy(true);
    const { data: created, code } = await callApi<Objection>(`/api/v1/periods/${period.id}/objections`, {
      reason_code: reason,
      description: description.trim(),
      deliverable_ids: picked,
    }).catch(failed);
    if (created) {
      toast.success(es ? "Objeción enviada." : "Objection sent.");
      onClose();
      await onChanged().catch(() => {});
      return;
    }
    const failure = code ?? "internal";
    setError(failure);
    if ([
      "invalid_deliverable_ids",
      "period_not_found",
      "period_not_validated",
      "objection_window_closed",
      "period_already_objected",
    ].includes(failure)) {
      await onChanged().catch(() => {});
    }
    setBusy(false);
  }

  const closes = period.objection_deadline ? instantOf(period.objection_deadline, es) : null;
  const text = (code: string) => (formErrors[code] ?? formErrors.internal)[es ? 1 : 0];
  const descriptionInvalid = error === "description_short" || error === "description_long" ||
    error === "invalid_description";

  return (
    <dialog
      ref={dialogRef}
      className={`${hub.dialogBackdrop} ${styles.dialog}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // Keep the Contract drawer open behind this dialog.
        event.preventDefault();
        event.stopPropagation();
        if (!busy) onClose();
      }}
      onClose={() => { if (!busy) onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
    >
      <div className={hub.dialog}>
        <div className={hub.dialogHead}>
          <div>
            <h2 id={titleId}>{es ? "Objetar con motivo" : "Object with a reason"}</h2>
            <p>
              {periodLabel(period.period_kind, period.sequence, es)}
              {closes && (
                <>
                  {" · "}
                  {es ? "puedes objetar hasta el " : "you can object until "}
                  <time dateTime={period.objection_deadline ?? undefined}>{closes}</time>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            className={hub.iconBtn}
            onClick={onClose}
            disabled={busy}
            aria-label={es ? "Cerrar" : "Close"}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <form className={styles.form} onSubmit={submit} aria-labelledby={titleId} aria-busy={busy} noValidate>
          <Alert tone="warning">
            {es
              ? "Solo hay una Objeción por Periodo y no se puede retirar."
              : "There is only one Objection per Period, and it cannot be withdrawn."}
          </Alert>
          {error && <Alert tone="error">{text(error)}</Alert>}
          <fieldset className={styles.fieldset} disabled={busy}>
            <legend>{es ? "Entregas a objetar" : "Deliverables to object to"}</legend>
            {options.length > 0 ? (
              <div className={styles.options}>
                {options.map((deliverable) => (
                  <label key={deliverable.id} className={styles.option}>
                    <input
                      type="checkbox"
                      checked={picked.includes(deliverable.id)}
                      onChange={(event) => {
                        setPicked((current) => event.target.checked
                          ? [...current, deliverable.id]
                          : current.filter((value) => value !== deliverable.id));
                        setError(null);
                      }}
                    />
                    <span className={styles.optionText}>
                      <span>
                        {es ? `Entrega ${deliverable.sequence}` : `Deliverable ${deliverable.sequence}`}
                      </span>
                      {deliverable.publication && (
                        <span className={styles.optionHint}>
                          {platformNames[deliverable.publication.platform] ?? deliverable.publication.platform}
                          {" · "}
                          <time dateTime={deliverable.publication.published_at}>
                            {instantOf(deliverable.publication.published_at, es)}
                          </time>
                        </span>
                      )}
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <p className={shared.note}>
                {es
                  ? "No hay Entregas válidas que se puedan objetar en este Periodo."
                  : "There are no valid Deliverables to object to in this Period."}
              </p>
            )}
          </fieldset>
          <fieldset className={styles.fieldset} disabled={busy}>
            <legend>{es ? "Motivo" : "Reason"}</legend>
            <div className={styles.options}>
              {reasonsFor[period.period_kind].map((code) => (
                <label key={code} className={styles.option}>
                  <input
                    type="radio"
                    name={reasonName}
                    value={code}
                    checked={reason === code}
                    onChange={() => {
                      setReason(code);
                      setError(null);
                    }}
                  />
                  <span>{reasonLabel(code, es)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className={hub.field} htmlFor={descriptionId}>
            <span>{es ? "Descripción" : "Description"}</span>
            <textarea
              id={descriptionId}
              rows={4}
              value={description}
              disabled={busy}
              aria-describedby={`${descriptionId}-hint`}
              aria-invalid={descriptionInvalid || undefined}
              placeholder={es
                ? "Explica qué requisito del brief no se cumplió."
                : "Explain which brief requirement was missed."}
              onChange={(event) => {
                setDescription(event.target.value);
                setError(null);
              }}
            />
            <span id={`${descriptionId}-hint`} className={hub.hint}>
              {es
                ? `De ${descriptionLength.min} a ${descriptionLength.max} caracteres (${characters(description)}). La leerán la otra parte y un Admin.`
                : `${descriptionLength.min} to ${descriptionLength.max} characters (${characters(description)}). The other side and an Admin will read it.`}
            </span>
          </label>
          <div className={hub.actions}>
            <button type="button" className={hub.quietBtn} onClick={onClose} disabled={busy}>
              {es ? "Cancelar" : "Cancel"}
            </button>
            <button type="submit" className={hub.primaryBtn} disabled={busy || options.length === 0}>
              {busy
                ? es ? "Enviando..." : "Sending..."
                : es ? "Enviar objeción" : "Send objection"}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
