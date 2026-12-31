"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Play, RefreshCw, UploadCloud, X } from "lucide-react";
import { toast } from "sonner";
import { Alert, ButtonAccentIcon, OnsetButton } from "@/components/ui";
import { callApi } from "@/lib/api-client";
import type { Contract, Party } from "@/lib/contract-view";
import {
  DeliverableError,
  decideDeliverableVersion,
  loadDeliverableVideo,
  uploadDeliverableVersion,
  type Decision,
  type DeliverableRow,
  type DeliverableStatus,
  type DeliverableVersion,
} from "@/lib/deliverable-client";
import { useLocale } from "@/lib/i18n";
import type { Text } from "@/lib/creator-onboarding";
import { reasonLabel } from "@/lib/objection-view";
import hub from "./brand/hub.module.css";
import styles from "./ContractDeliverables.module.css";

const failed = () => ({ data: undefined, code: "internal" });

const statusLabels: Record<DeliverableStatus, Text> = {
  pending: ["Waiting for video", "Pendiente de video"],
  submitted: ["In review", "En revisión"],
  changes_requested: ["Changes requested", "Cambios pedidos"],
  approved: ["Approved", "Aprobado"],
  missed: ["Missed", "Atrasado"],
  excused: ["Excused", "Justificado"],
};

const statusChips: Record<DeliverableStatus, string> = {
  pending: hub.chip_scheduled,
  submitted: hub.chip_review,
  changes_requested: hub.chip_changes,
  approved: hub.chip_approved,
  missed: hub.chip_changes,
  excused: hub.chip_planned,
};

const decisionLabels: Record<NonNullable<DeliverableVersion["decision"]>, Text> = {
  approved: ["Approved", "Aprobada"],
  changes_requested: ["Changes requested", "Cambios pedidos"],
  auto_approved: ["Auto-approved", "Aprobada automáticamente"],
};

const errors: Record<string, Text> = {
  choose_video: ["Choose a video first.", "Elige un video primero."],
  invalid_video_file: [
    "Choose an MP4, MOV, M4V or WebM video up to 100 MiB.",
    "Elige un video MP4, MOV, M4V o WebM de hasta 100 MiB.",
  ],
  upload_failed: [
    "The video could not be uploaded. Try again.",
    "No se pudo subir el video. Inténtalo de nuevo.",
  ],
  upload_repeated: [
    "That upload was already used. Choose the video again.",
    "Esa subida ya se usó. Elige el video de nuevo.",
  ],
  upload_in_progress: [
    "The file is still being saved. Try again.",
    "El archivo se está guardando. Inténtalo de nuevo.",
  ],
  invalid_file: [
    "The video is damaged or does not match the upload.",
    "El video está dañado o no coincide con la subida.",
  ],
  deliverable_not_found: [
    "We could not find this Deliverable.",
    "No encontramos esta Entrega.",
  ],
  version_not_found: [
    "We could not find this Version.",
    "No encontramos esta Versión.",
  ],
  deliverable_not_open: [
    "This Deliverable does not take a video now.",
    "Esta Entrega no admite un video ahora.",
  ],
  revision_rounds_exhausted: [
    "The Contract has no more rounds of changes.",
    "El Contrato ya no tiene más rondas de cambios.",
  ],
  invalid_video_asset_id: [
    "We could not confirm the video. Upload it again.",
    "No pudimos confirmar el video. Súbelo de nuevo.",
  ],
  already_decided: [
    "This Version already has a decision. Refresh to see it.",
    "Esta Versión ya tiene una decisión. Actualiza para verla.",
  ],
  version_not_waiting: [
    "This Version does not wait for a decision. Refresh to see the latest one.",
    "Esta Versión no espera una decisión. Actualiza para ver la última.",
  ],
  invalid_decision_comment: [
    "Write a comment to request changes.",
    "Escribe un comentario para pedir cambios.",
  ],
  video_not_found: [
    "The video of this Version is not available.",
    "El video de esta Versión no está disponible.",
  ],
  video_unavailable: [
    "The video could not be loaded. Try again.",
    "No se pudo cargar el video. Inténtalo de nuevo.",
  ],
  unauthenticated: ["Sign in again to continue.", "Inicia sesión de nuevo para continuar."],
  internal: [
    "Something failed on our side. Try again.",
    "Algo falló de nuestro lado. Inténtalo de nuevo.",
  ],
};

function errorText(code: string | null, es: boolean) {
  if (!code) return "";
  return (errors[code] ?? errors.internal)[es ? 1 : 0];
}

function text(value: Text, es: boolean) {
  return value[es ? 1 : 0];
}

function when(iso: string, es: boolean, withTime = false) {
  return new Date(iso).toLocaleString(es ? "es-MX" : "en-US", {
    day: "numeric",
    month: "short",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
  });
}

/** The Classic UGC Deliverables of a Contract, inside the contract drawer. */
export function ContractDeliverables({ contract, party }: { contract: Contract; party: Party }) {
  const es = useLocale()[0] === "es";
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["contract-deliverables", contract.id],
    queryFn: () =>
      callApi<{ deliverables: DeliverableRow[] }>(`/api/v1/contracts/${contract.id}/deliverables`).catch(failed),
    staleTime: 0,
    gcTime: 0,
  });

  return (
    <section className={styles.section} aria-label={es ? "Entregables" : "Deliverables"}>
      <div className={styles.sectionHead}>
        <div>
          <h3 className={styles.overline}>{es ? "Entregables" : "Deliverables"}</h3>
          <p className={styles.intro}>
            {party === "creator"
              ? es
                ? "Sube el video de cada Entrega y sigue la decisión de la Marca."
                : "Upload each Deliverable video and follow the Brand's decision."
              : es
                ? "Revisa el video de la Creadora y aprueba o pide cambios."
                : "Review the Creator's video and approve it or request changes."}
          </p>
        </div>
        <button
          type="button"
          className={styles.refresh}
          onClick={() => void refetch()}
          aria-label={es ? "Actualizar Entregables" : "Refresh Deliverables"}
          disabled={isFetching}
        >
          <RefreshCw size={14} aria-hidden="true" className={isFetching ? styles.spin : undefined} />
        </button>
      </div>

      {party === "creator" && contract.status === "active" && (
        <ol className={styles.steps} aria-label={es ? "Pasos para entregar tu video" : "Steps to deliver your video"}>
          <li>
            <span>1</span>
            <div>
              <strong>{es ? "Elige el video" : "Choose the video"}</strong>
              <span>{es ? "MP4, MOV, M4V o WebM · hasta 100 MiB." : "MP4, MOV, M4V or WebM · up to 100 MiB."}</span>
            </div>
          </li>
          <li>
            <span>2</span>
            <div>
              <strong>{es ? "La Marca lo revisa" : "The Brand reviews it"}</strong>
              <span>{es ? "Aprueba o pide cambios con un comentario." : "Approves it or requests changes with a comment."}</span>
            </div>
          </li>
          <li>
            <span>3</span>
            <div>
              <strong>{es ? "Si pide cambios" : "If changes are requested"}</strong>
              <span>{es ? "Sube una nueva Versión cuando esté lista." : "Upload a new Version when it is ready."}</span>
            </div>
          </li>
        </ol>
      )}

      {contract.status !== "active" && !(party === "brand" && contract.status === "paused") && (
        <p className={styles.note}>
          {party === "creator"
            ? es
              ? "El Contrato debe estar activo para subir videos."
              : "The Contract must be active to upload videos."
            : es
              ? "El Contrato ya no admite decisiones."
              : "The Contract no longer takes decisions."}
        </p>
      )}

      {!data?.data ? (
        <div className={styles.loading}>
          <p role="status">{es ? "Cargando Entregables..." : "Loading Deliverables..."}</p>
          {!isFetching && (
            <button type="button" className={hub.textLink} onClick={() => void refetch()}>
              {es ? "Reintentar" : "Try again"}
            </button>
          )}
        </div>
      ) : data.data.deliverables.length === 0 ? (
        <p className={styles.note}>
          {es ? "Este Contrato todavía no tiene Entregables." : "This Contract has no Deliverables yet."}
        </p>
      ) : (
        <div className={styles.list}>
          {data.data.deliverables.map((deliverable) => (
            <DeliverableCard
              key={deliverable.id}
              deliverable={deliverable}
              contract={contract}
              party={party}
              es={es}
              onChanged={() => refetch()}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function DeliverableCard({
  deliverable,
  contract,
  party,
  es,
  onChanged,
}: {
  deliverable: DeliverableRow;
  contract: Contract;
  party: Party;
  es: boolean;
  onChanged: () => Promise<unknown> | void;
}) {
  const versions = [...deliverable.versions].sort((a, b) => a.round - b.round);
  const latest = versions.at(-1);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deciding, setDeciding] = useState(false);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadController = useRef<AbortController | null>(null);
  useEffect(() => () => uploadController.current?.abort(), []);

  const classic = contract.kind === "classic";
  const canUpload = party === "creator" && classic && contract.status === "active" &&
    (deliverable.status === "pending" || deliverable.status === "changes_requested");
  const maxRounds = contract.classic_terms?.max_revision_rounds;
  const exhausted = canUpload && deliverable.status === "changes_requested" &&
    typeof maxRounds === "number" && versions.length > maxRounds;
  const canDecide = party === "brand" && classic && ["active", "paused"].includes(contract.status) &&
    deliverable.status === "submitted" && latest !== undefined && latest.decision === null;
  const invalid = deliverable.validation === "invalid";

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (uploading) return;
    if (!file) {
      setError("choose_video");
      return;
    }
    setError(null);
    setUploading(true);
    const controller = new AbortController();
    uploadController.current = controller;
    try {
      await uploadDeliverableVersion(deliverable.id, file, controller.signal);
      if (controller.signal.aborted) return;
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
      toast.success(es ? "Versión enviada. La Marca la revisará." : "Version sent. The Brand will review it.");
      await onChanged();
    } catch (e) {
      if (!controller.signal.aborted) {
        setError(e instanceof DeliverableError ? e.code : "upload_failed");
      }
    } finally {
      uploadController.current = null;
      setUploading(false);
    }
  }

  async function decide(decision: Decision) {
    if (deciding || !latest) return;
    const trimmed = comment.trim();
    if (decision === "changes_requested" && !trimmed) {
      setError("invalid_decision_comment");
      return;
    }
    setError(null);
    setDeciding(true);
    try {
      await decideDeliverableVersion(latest.id, decision, trimmed || null);
      setComment("");
      toast.success(
        decision === "approved"
          ? es ? "Video aprobado." : "Video approved."
          : es ? "Cambios pedidos a la Creadora." : "Changes requested from the Creator.",
      );
      await onChanged();
    } catch (e) {
      setError(e instanceof DeliverableError ? e.code : "internal");
    } finally {
      setDeciding(false);
    }
  }

  return (
    <article className={styles.card}>
      <div className={styles.cardHead}>
        <div>
          <p className={styles.overline}>{es ? `Video ${deliverable.sequence}` : `Video ${deliverable.sequence}`}</p>
          <p className={styles.due}>
            {es ? `Vence ${when(deliverable.due_at, es)}` : `Due ${when(deliverable.due_at, es)}`}
          </p>
        </div>
        <span className={`${hub.chip} ${invalid ? hub.chip_changes : statusChips[deliverable.status]}`}>
          {invalid ? (es ? "Inválida" : "Invalid") : text(statusLabels[deliverable.status], es)}
        </span>
      </div>

      {invalid && deliverable.invalid_reason && (
        <p className={styles.note}>
          {es ? "Motivo: " : "Reason: "}
          {reasonLabel(deliverable.invalid_reason, es)}
        </p>
      )}

      {error && <Alert tone="error">{errorText(error, es)}</Alert>}

      {versions.length > 0 ? (
        <ol className={styles.versions}>
          {versions.map((version) => (
            <li key={version.id} className={styles.version}>
              <div className={styles.versionHead}>
                <div className={styles.versionTitle}>
                  <span className={styles.versionRound}>
                    {es ? `Versión ${version.round + 1}` : `Version ${version.round + 1}`}
                  </span>
                  {version.round === 0 && <span className={styles.tag}>{es ? "Original" : "Original"}</span>}
                  <span className={styles.date}>{when(version.submitted_at, es, true)}</span>
                </div>
                <span
                  className={`${hub.chip} ${
                    version.decision === null
                      ? hub.chip_review
                      : version.decision === "changes_requested"
                        ? hub.chip_changes
                        : hub.chip_approved
                  }`}
                >
                  {version.decision === null
                    ? es ? "En revisión" : "In review"
                    : text(decisionLabels[version.decision], es)}
                </span>
              </div>
              {version.decision_comment && (
                <p className={styles.comment}>
                  <strong>{es ? "Comentario de la Marca: " : "Brand comment: "}</strong>
                  {version.decision_comment}
                </p>
              )}
              <VersionVideo version={version} es={es} />
            </li>
          ))}
        </ol>
      ) : (
        <p className={styles.note}>
          {es ? "Todavía no hay Versiones de esta Entrega." : "There are no Versions of this Deliverable yet."}
        </p>
      )}

      {exhausted && !error && (
        <Alert tone="warning">
          {es
            ? "No quedan rondas de cambios para esta Entrega."
            : "No rounds of changes remain for this Deliverable."}
        </Alert>
      )}

      {canUpload && !exhausted && (
        <form className={styles.uploadForm} onSubmit={upload}>
          <label className={styles.uploadZone}>
            <UploadCloud size={19} aria-hidden="true" />
            <span>
              {uploading
                ? es ? "Subiendo video..." : "Uploading video..."
                : file
                  ? file.name
                  : es ? "Elegir video" : "Choose video"}
            </span>
            <span className={styles.uploadHint}>
              {es
                ? "MP4, MOV, M4V o WebM · hasta 100 MiB. Solo tú y la Marca pueden verlo."
                : "MP4, MOV, M4V or WebM · up to 100 MiB. Only you and the Brand can see it."}
            </span>
            <input
              ref={inputRef}
              type="file"
              accept="video/mp4,video/quicktime,video/x-m4v,video/webm"
              className={styles.fileInput}
              disabled={uploading}
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setError(null);
              }}
            />
          </label>
          <div className={styles.uploadActions}>
            <OnsetButton type="submit" variant="primary" size="md" disabled={uploading || !file}>
              <ButtonAccentIcon>
                <UploadCloud size={15} aria-hidden="true" />
              </ButtonAccentIcon>
              <span>
                {uploading
                  ? es ? "Subiendo..." : "Uploading..."
                  : deliverable.status === "changes_requested"
                    ? es ? "Subir nueva Versión" : "Upload new Version"
                    : es ? "Subir video" : "Upload video"}
              </span>
            </OnsetButton>
          </div>
        </form>
      )}

      {canDecide && latest && (
        <div className={styles.decisionForm}>
          <label className={styles.field}>
            <span>{es ? "Comentario para la Creadora" : "Comment for the Creator"}</span>
            <textarea
              className={styles.textarea}
              rows={3}
              maxLength={2000}
              value={comment}
              onChange={(event) => {
                setComment(event.target.value);
                if (error === "invalid_decision_comment") setError(null);
              }}
              placeholder={es
                ? "Qué funcionó o qué necesita cambiar (obligatorio para pedir cambios)"
                : "What worked or what needs to change (required to request changes)"}
              disabled={deciding}
            />
          </label>
          <div className={styles.decisionActions}>
            <OnsetButton type="button" variant="primary" size="md" disabled={deciding} onClick={() => void decide("approved")}>
              <span>{es ? "Aprobar video" : "Approve video"}</span>
              <ButtonAccentIcon>
                <Check size={15} aria-hidden="true" />
              </ButtonAccentIcon>
            </OnsetButton>
            <OnsetButton
              type="button"
              variant="secondary"
              size="md"
              disabled={deciding || !comment.trim()}
              onClick={() => void decide("changes_requested")}
            >
              <span>{es ? "Pedir cambios" : "Request changes"}</span>
            </OnsetButton>
          </div>
        </div>
      )}
    </article>
  );
}

function VersionVideo({ version, es }: { version: DeliverableVersion; es: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.videoBlock}>
      <button
        type="button"
        className={styles.videoToggle}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X size={14} aria-hidden="true" /> : <Play size={14} fill="currentColor" aria-hidden="true" />}
        <span>{open ? es ? "Ocultar video" : "Hide video" : es ? "Ver video" : "View video"}</span>
      </button>
      {open && <VersionPlayer versionId={version.id} es={es} />}
    </div>
  );
}

function VersionPlayer({ versionId, es }: { versionId: string; es: boolean }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = "";
    loadDeliverableVideo(versionId, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e instanceof DeliverableError ? e.code : "video_unavailable");
        }
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [versionId]);

  if (error) return <Alert tone="error">{errorText(error, es)}</Alert>;
  if (!url) {
    return (
      <p role="status" className={styles.note}>
        {es ? "Cargando video..." : "Loading video..."}
      </p>
    );
  }
  return (
    <div className={styles.playerWrap}>
      <video
        className={styles.video}
        controls
        playsInline
        src={url}
        aria-label={es ? "Video de la Versión" : "Version video"}
        onError={() => setError("video_unavailable")}
      />
    </div>
  );
}
