"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loading } from "@/app/onboarding/CreatorParts";
import { PageHeader } from "@/components/app/brand/bits";
import hub from "@/components/app/brand/hub.module.css";
import { Alert, SegmentedControl } from "@/components/ui";
import { getAmplifyBrowserClient } from "@/lib/amplify-client";
import { callApi } from "@/lib/api-client";
import type { Text } from "@/lib/creator-onboarding";
import { useLocale } from "@/lib/i18n";
import { noteLength, type AdminObjection, type Objection } from "@/lib/objections";
import { characters, periodLabel, reasonLabel, resultLabels, stateLabel, validNote } from "@/lib/objection-view";
import { useAccount } from "@/lib/use-account";
import styles from "./AdminObjections.module.css";

const failed = () => ({ data: undefined, code: "internal" });

const stateChips: Record<AdminObjection["status"], string> = {
  open: hub.chip_review,
  upheld: hub.chip_changes,
  rejected: hub.chip_planned,
};

const platformNames: Record<string, string> = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" };

const resolveErrors: Record<string, Text> = {
  choose_decision: ["Decide every Deliverable.", "Decide cada Entrega."],
  note_required: ["Write a resolution note.", "Escribe una nota de resolución."],
  note_too_long: [
    `The note can have up to ${noteLength.max} characters.`,
    `La nota puede tener hasta ${noteLength.max} caracteres.`,
  ],
  unauthenticated: ["Sign in again to continue.", "Inicia sesión de nuevo para continuar."],
  terms_pending: ["Accept the terms of service to continue.", "Acepta los términos del servicio para continuar."],
  not_admin: ["You do not have access to this page.", "No tienes acceso a esta página."],
  permission_required: [
    "Your role does not allow resolving Objections.",
    "Tu rol no permite resolver Objeciones.",
  ],
  identification_required: [
    "Sign in again to resolve this Objection. What you wrote is saved.",
    "Vuelve a identificarte para resolver esta Objeción. Lo que escribiste está guardado.",
  ],
  invalid_deliverables: [
    "Decide every Deliverable. Refresh the list and try again.",
    "Decide cada Entrega. Actualiza la lista e inténtalo de nuevo.",
  ],
  invalid_resolution_note: [
    `Write a resolution note of up to ${noteLength.max} characters.`,
    `Escribe una nota de resolución de hasta ${noteLength.max} caracteres.`,
  ],
  invalid_body: [
    "We could not read the form. Check it and try again.",
    "No pudimos leer el formulario. Revísalo e inténtalo de nuevo.",
  ],
  objection_not_found: [
    "We could not find this Objection. We refreshed the list.",
    "No encontramos esta Objeción. Actualizamos la lista.",
  ],
  objection_already_resolved: [
    "This Objection was already resolved. We refreshed the list.",
    "Esta Objeción ya fue resuelta. Actualizamos la lista.",
  ],
  internal: ["Something failed on our side. Try again.", "Algo falló de nuestro lado. Inténtalo de nuevo."],
};

const draftKey = (objectionId: string) => `onset:admin-objection-draft:${objectionId}`;

type Draft = { decisions: Record<string, boolean>; note: string };

function readDraft(objection: AdminObjection): Draft {
  const empty: Draft = { decisions: {}, note: "" };
  if (typeof window === "undefined") return empty;
  try {
    const saved = window.sessionStorage.getItem(draftKey(objection.id));
    if (!saved) return empty;
    const draft = JSON.parse(saved) as { decisions?: unknown; note?: unknown };
    const decisions: Record<string, boolean> = {};
    if (draft.decisions && typeof draft.decisions === "object" && !Array.isArray(draft.decisions)) {
      for (const deliverable of objection.deliverables) {
        const value = (draft.decisions as Record<string, unknown>)[deliverable.deliverable_id];
        if (typeof value === "boolean") decisions[deliverable.deliverable_id] = value;
      }
    }
    return { decisions, note: typeof draft.note === "string" ? draft.note : "" };
  } catch {
    return empty;
  }
}

function isHttps(url: string) {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

const dayOf = (value: string, es: boolean) =>
  new Date(value).toLocaleDateString(es ? "es-MX" : "en-US", { dateStyle: "medium", timeZone: "UTC" });

const instantOf = (value: string, es: boolean) =>
  new Date(value).toLocaleString(es ? "es-MX" : "en-US", { dateStyle: "medium", timeStyle: "short" });

/** The Admin queue of Objections. The API decides who may read and resolve them. */
export function AdminObjections() {
  const es = useLocale()[0] === "es";
  const account = useAccount();
  const userId = account.kind === "signed-in" ? account.id : null;
  const [filter, setFilter] = useState<"open" | "all">("open");
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["admin-objections", userId, filter],
    queryFn: () => callApi<{ objections: AdminObjection[] }>(
      `/api/v1/admin/objections${filter === "open" ? "?status=open" : ""}`,
    ).catch(failed),
    enabled: userId !== null,
    staleTime: 0,
    gcTime: 0,
  });

  const code = isFetching ? undefined : data?.code;
  if (account.kind === "signed-out" || code === "unauthenticated") {
    return (
      <div className={hub.empty}>
        <strong>{es ? "Inicia sesión para continuar" : "Sign in to continue"}</strong>
        <Link href="/login?next=/admin/objections" className={hub.primaryBtn}>
          {es ? "Iniciar sesión" : "Sign in"}
        </Link>
      </div>
    );
  }
  if (account.kind === "demo" || code === "not_admin") {
    return (
      <div className={hub.empty}>
        <strong>{es ? "No tienes acceso a esta página" : "You do not have access to this page"}</strong>
      </div>
    );
  }

  if (!data?.data) {
    return (
      <Loading
        code={account.kind === "error" ? "internal" : code}
        what={["the objections", "las objeciones"]}
        onRetry={() => (account.kind === "error" ? window.location.reload() : void refetch())}
      />
    );
  }
  const { objections } = data.data;
  return (
    <div className={hub.page}>
      <PageHeader
        title={es ? "Objeciones" : "Objections"}
        meta={[es ? "Resolver una Objeción es definitivo" : "Resolving an Objection is final"]}
        actions={<Link href="/app" className={hub.ghostBtn}>{es ? "Volver a la app" : "Back to the app"}</Link>}
      />
      <SegmentedControl
        label={es ? "Qué objeciones ver" : "Which objections to see"}
        value={filter}
        onChange={setFilter}
        options={[
          { value: "open", label: es ? "Abiertas" : "Open" },
          { value: "all", label: es ? "Todas" : "All" },
        ]}
      />
      {objections.length === 0 ? (
        <div className={hub.empty}>
          <strong>
            {filter === "open"
              ? es ? "No hay Objeciones abiertas" : "There are no open Objections"
              : es ? "Todavía no hay Objeciones" : "There are no Objections yet"}
          </strong>
        </div>
      ) : (
        <ul className="grid gap-3">
          {objections.map((objection) => (
            <li key={objection.id} className={hub.card}>
              <ObjectionCard objection={objection} es={es} onResolved={() => refetch()} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ObjectionCard({
  objection,
  es,
  onResolved,
}: {
  objection: AdminObjection;
  es: boolean;
  onResolved: () => Promise<unknown>;
}) {
  return (
    <>
      <div className={hub.cardHead}>
        <div>
          <h2>{objection.campaign.title}</h2>
          <p className={`${hub.muted} text-sm`}>
            {objection.brand.name} · {objection.creator.display_name} (@{objection.creator.username})
          </p>
        </div>
        <span className={`${hub.chip} ${stateChips[objection.status]}`}>
          {stateLabel(objection.status, es)}
        </span>
      </div>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className={hub.overline}>{es ? "Periodo" : "Period"}</dt>
          <dd>
            {periodLabel(objection.period.period_kind, objection.period.sequence, es)}
            <br />
            <time dateTime={objection.period.starts_on}>{dayOf(objection.period.starts_on, es)}</time>
            {" – "}
            <time dateTime={objection.period.ends_on}>{dayOf(objection.period.ends_on, es)}</time>
            {objection.period.objection_deadline && (
              <>
                <br />
                <span className={hub.muted}>
                  {es ? "Plazo para objetar: " : "Objection window: "}
                  <time dateTime={objection.period.objection_deadline}>
                    {instantOf(objection.period.objection_deadline, es)}
                  </time>
                </span>
              </>
            )}
          </dd>
        </div>
        <div>
          <dt className={hub.overline}>{es ? "Motivo" : "Reason"}</dt>
          <dd>{reasonLabel(objection.reason_code, es)}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className={hub.overline}>{es ? "Descripción" : "Description"}</dt>
          <dd className="whitespace-pre-line break-words">{objection.description}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className={hub.overline}>{es ? "Brief de la campaña" : "Campaign brief"}</dt>
          <dd className="whitespace-pre-line break-words">{objection.campaign.brief}</dd>
        </div>
      </dl>

      <section className={styles.section} aria-label={es ? "Entregas" : "Deliverables"}>
        <h3 className={hub.overline}>{es ? "Entregas" : "Deliverables"}</h3>
        <ul className={styles.deliverables}>
          {objection.deliverables.map((deliverable) => (
            <DeliverableItem key={deliverable.deliverable_id} deliverable={deliverable} es={es} />
          ))}
        </ul>
      </section>

      {objection.status !== "open" && objection.resolution_note && (
        <section className={styles.section} aria-label={es ? "Nota de resolución" : "Resolution note"}>
          <h3 className={hub.overline}>{es ? "Nota de resolución" : "Resolution note"}</h3>
          <p className={`${styles.body} whitespace-pre-line break-words`}>{objection.resolution_note}</p>
        </section>
      )}

      {objection.status === "open" && (
        <ResolveForm objection={objection} es={es} onResolved={onResolved} />
      )}
    </>
  );
}

function DeliverableItem({
  deliverable,
  es,
}: {
  deliverable: AdminObjection["deliverables"][number];
  es: boolean;
}) {
  const publication = deliverable.publication;
  const platform = publication ? platformNames[publication.platform] ?? publication.platform : "";
  const linkable = publication ? isHttps(publication.url) : false;
  return (
    <li className={styles.deliverable}>
      <div className={styles.deliverableHead}>
        <strong>{es ? `Entrega ${deliverable.sequence}` : `Deliverable ${deliverable.sequence}`}</strong>
        {deliverable.upheld !== null && (
          <span className={`${hub.chip} ${deliverable.upheld ? hub.chip_changes : hub.chip_planned}`}>
            {deliverable.upheld ? resultLabels.upheld[es ? 1 : 0] : resultLabels.rejected[es ? 1 : 0]}
          </span>
        )}
      </div>
      <dl className={styles.deliverableDates}>
        <div>
          <dt className={hub.overline}>{es ? "Vence" : "Due"}</dt>
          <dd><time dateTime={deliverable.due_at}>{instantOf(deliverable.due_at, es)}</time></dd>
        </div>
        {deliverable.submitted_at && (
          <div>
            <dt className={hub.overline}>{es ? "Última Versión" : "Last Version"}</dt>
            <dd><time dateTime={deliverable.submitted_at}>{instantOf(deliverable.submitted_at, es)}</time></dd>
          </div>
        )}
        {publication && (
          <div>
            <dt className={hub.overline}>{es ? "Publicación" : "Publication"}</dt>
            <dd>
              <span>
                {platform} · <time dateTime={publication.published_at}>{instantOf(publication.published_at, es)}</time>
              </span>
              {linkable ? (
                <a
                  className={`${hub.textLink} ${styles.publicationLink}`}
                  href={publication.url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={es
                    ? `Abrir publicación de la Entrega ${deliverable.sequence} en ${platform} (se abre en una pestaña nueva)`
                    : `Open publication of Deliverable ${deliverable.sequence} on ${platform} (opens in a new tab)`}
                >
                  {publication.url}
                </a>
              ) : (
                <span className={styles.urlText}>{publication.url}</span>
              )}
            </dd>
          </div>
        )}
      </dl>
    </li>
  );
}

function ResolveForm({
  objection,
  es,
  onResolved,
}: {
  objection: AdminObjection;
  es: boolean;
  onResolved: () => Promise<unknown>;
}) {
  const noteId = useId();
  const router = useRouter();
  const [initial] = useState(() => readDraft(objection));
  const [decisions, setDecisions] = useState<Record<string, boolean>>(initial.decisions);
  const [note, setNote] = useState(initial.note);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try {
      if (!note && Object.keys(decisions).length === 0) {
        window.sessionStorage.removeItem(draftKey(objection.id));
      } else {
        window.sessionStorage.setItem(draftKey(objection.id), JSON.stringify({ decisions, note }));
      }
    } catch {
      // Storage can be unavailable; the form still holds what was written.
    }
  }, [objection.id, decisions, note]);

  function clearDraft() {
    try {
      window.sessionStorage.removeItem(draftKey(objection.id));
    } catch {
      // Nothing to clear.
    }
  }

  function editError() {
    setError((current) => current === "identification_required" ? current : null);
  }

  async function reidentify() {
    try {
      await getAmplifyBrowserClient()?.auth.signOut();
    } catch {
      // The sign-in page signs out too if the session is still open.
    }
    router.push("/login?next=/admin/objections");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const missing = objection.deliverables.some(
      (deliverable) => typeof decisions[deliverable.deliverable_id] !== "boolean",
    );
    if (missing) {
      setError("choose_decision");
      return;
    }
    if (!validNote(note)) {
      setError(characters(note) < noteLength.min ? "note_required" : "note_too_long");
      return;
    }
    if (!window.confirm(
      es
        ? "¿Resolver esta Objeción? No se puede cambiar después."
        : "Resolve this objection? It cannot be changed afterward.",
    )) return;

    setError(null);
    setBusy(true);
    const result = await callApi<Objection>(`/api/v1/admin/objections/${objection.id}/resolve`, {
      deliverables: objection.deliverables.map((deliverable) => ({
        deliverable_id: deliverable.deliverable_id,
        upheld: decisions[deliverable.deliverable_id],
      })),
      resolution_note: note.trim(),
    }).catch(failed);

    if (result.data) {
      clearDraft();
      toast.success(es ? "Objeción resuelta." : "Objection resolved.");
      await onResolved().catch(() => {});
      setBusy(false);
      return;
    }
    const code = result.code ?? "internal";
    if (code === "objection_already_resolved" || code === "objection_not_found") {
      clearDraft();
      toast.error((resolveErrors[code] ?? resolveErrors.internal)[es ? 1 : 0]);
      await onResolved().catch(() => {});
      setBusy(false);
      return;
    }
    setError(code);
    setBusy(false);
  }

  const text = (code: string) => (resolveErrors[code] ?? resolveErrors.internal)[es ? 1 : 0];
  const noteInvalid = error === "note_required" || error === "note_too_long" || error === "invalid_resolution_note";

  return (
    <form className={styles.resolveForm} onSubmit={submit} aria-busy={busy} noValidate>
      <h3 className={hub.overline}>{es ? "Resolver Objeción" : "Resolve Objection"}</h3>
      <p className={styles.notice}>
        {es
          ? "Se resuelve una sola vez. Las dos partes leerán la nota."
          : "It is resolved only once. Both sides will read the note."}
      </p>
      {error && (
        <Alert tone="error">
          {text(error)}
          {error === "identification_required" && (
            <div className={styles.reidentify}>
              <button type="button" className={hub.primaryBtn} onClick={() => void reidentify()}>
                {es ? "Cerrar sesión y volver a entrar" : "Sign out and sign in again"}
              </button>
            </div>
          )}
        </Alert>
      )}
      <div className={styles.decisions}>
        {objection.deliverables.map((deliverable) => {
          const name = `${noteId}-${deliverable.deliverable_id}`;
          const chosen = decisions[deliverable.deliverable_id];
          return (
            <fieldset key={deliverable.deliverable_id} className={styles.fieldset} disabled={busy}>
              <legend>
                {es ? `Entrega ${deliverable.sequence}` : `Deliverable ${deliverable.sequence}`}
              </legend>
              <div className={styles.options}>
                <label className={styles.option}>
                  <input
                    type="radio"
                    name={name}
                    value="upheld"
                    checked={chosen === true}
                    onChange={() => {
                      setDecisions((current) => ({ ...current, [deliverable.deliverable_id]: true }));
                      editError();
                    }}
                  />
                  <span>{resultLabels.upheld[es ? 1 : 0]}</span>
                </label>
                <label className={styles.option}>
                  <input
                    type="radio"
                    name={name}
                    value="rejected"
                    checked={chosen === false}
                    onChange={() => {
                      setDecisions((current) => ({ ...current, [deliverable.deliverable_id]: false }));
                      editError();
                    }}
                  />
                  <span>{resultLabels.rejected[es ? 1 : 0]}</span>
                </label>
              </div>
            </fieldset>
          );
        })}
      </div>
      <label className={hub.field} htmlFor={noteId}>
        <span>{es ? "Nota de resolución" : "Resolution note"}</span>
        <textarea
          id={noteId}
          rows={4}
          value={note}
          disabled={busy}
          aria-describedby={`${noteId}-hint`}
          aria-invalid={noteInvalid || undefined}
          placeholder={es ? "Explica por qué." : "Explain why."}
          onChange={(event) => {
            setNote(event.target.value);
            editError();
          }}
        />
        <span id={`${noteId}-hint`} className={hub.hint}>
          {es
            ? `Obligatoria, hasta ${noteLength.max} caracteres (${characters(note)}).`
            : `Required, up to ${noteLength.max} characters (${characters(note)}).`}
        </span>
      </label>
      <div className={hub.actions}>
        <button type="submit" className={hub.primaryBtn} disabled={busy}>
          {busy
            ? es ? "Resolviendo..." : "Resolving..."
            : es ? "Resolver Objeción" : "Resolve Objection"}
        </button>
      </div>
    </form>
  );
}
