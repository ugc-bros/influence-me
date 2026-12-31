"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loading } from "@/app/onboarding/CreatorParts";
import { languages, states } from "@/app/onboarding/creator-options";
import { PageHeader } from "@/components/app/brand/bits";
import hub from "@/components/app/brand/hub.module.css";
import { VideoViewer } from "@/components/app/VideoViewer";
import { Alert } from "@/components/ui";
import { callApi } from "@/lib/api-client";
import { platforms, type Platform, type Text } from "@/lib/creator-onboarding";
import { reviewNoteMax, type AdminCreator } from "@/lib/creator-review-view";
import { useLocale } from "@/lib/i18n";
import { useAccount } from "@/lib/use-account";

const failed = () => ({ data: undefined, code: "internal" });

const errors: Record<string, Text> = {
  note_required: ["Explain what the creator has to correct.", "Explica a la Creadora qué tiene que corregir."],
  invalid_review_note: [`Write a note of up to ${reviewNoteMax} characters.`, `Escribe una nota de hasta ${reviewNoteMax} caracteres.`],
  permission_required: ["Your role does not allow verifying creators.", "Tu rol no permite verificar Creadoras."],
  own_profile: ["You cannot decide on your own profile.", "No puedes decidir sobre tu propio perfil."],
  creator_not_in_review: ["This profile no longer waits for review. We refreshed the list.", "Este perfil ya no espera revisión. Actualizamos la lista."],
  creator_not_found: ["We could not find this creator. We refreshed the list.", "No encontramos a esta Creadora. Actualizamos la lista."],
  unauthenticated: ["Sign in again to continue.", "Inicia sesión de nuevo para continuar."],
  internal: ["Something failed on our side. Try again.", "Algo falló de nuestro lado. Inténtalo de nuevo."],
};

/** The Verification queue. The API decides who may read it and who may decide. */
export function AdminCreators() {
  const es = useLocale()[0] === "es";
  const account = useAccount();
  const userId = account.kind === "signed-in" ? account.id : null;
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["admin-creators", userId],
    queryFn: () => callApi<{ creators: AdminCreator[] }>("/api/v1/admin/creators?status=in_review").catch(failed),
    enabled: userId !== null,
    staleTime: 0,
    gcTime: 0,
  });

  const code = isFetching ? undefined : data?.code;
  if (account.kind === "signed-out" || code === "unauthenticated") {
    return (
      <div className={hub.empty}>
        <strong>{es ? "Inicia sesión para continuar" : "Sign in to continue"}</strong>
        <Link href="/login?next=/admin/creators" className={hub.primaryBtn}>{es ? "Iniciar sesión" : "Sign in"}</Link>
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
    return <Loading code={account.kind === "error" ? "internal" : code} what={["the creators", "las Creadoras"]}
      onRetry={() => (account.kind === "error" ? window.location.reload() : void refetch())} />;
  }
  const { creators } = data.data;
  return (
    <div className={hub.page}>
      <PageHeader title={es ? "Creadoras por verificar" : "Creators to verify"}
        meta={[es ? "Primero la que lleva más tiempo esperando" : "The one waiting longest goes first"]}
        actions={<Link href="/app" className={hub.ghostBtn}>{es ? "Volver a la app" : "Back to the app"}</Link>} />
      {creators.length === 0 ? (
        <div className={hub.empty}>
          <strong>{es ? "No hay perfiles por revisar" : "There are no profiles to review"}</strong>
        </div>
      ) : (
        <ul className="grid gap-3">
          {creators.map((creator) => (
            <li key={creator.id} className={hub.card}>
              <CreatorCard creator={creator} es={es} onDecided={() => refetch()} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CreatorCard({ creator, es, onDecided }: { creator: AdminCreator; es: boolean; onDecided: () => Promise<unknown> }) {
  const lang = es ? 1 : 0;
  const country = creator.country && new Intl.DisplayNames([es ? "es" : "en"], { type: "region" }).of(creator.country);
  const place = [creator.state && (states[creator.state] ?? creator.state), country].filter(Boolean).join(", ");
  const facts: [string, string][] = [
    [es ? "Frase" : "Tagline", creator.tagline ?? ""],
    [es ? "Ubicación" : "Location", place],
    [es ? "Idiomas" : "Languages", creator.languages.map((code) => languages[code]?.[lang] ?? code).join(", ")],
    [es ? "Nichos" : "Niches", creator.niches.map(({ name }) => name).join(", ")],
  ];
  return (
    <>
      <div className={hub.cardHead}>
        <div>
          <h2>{creator.display_name}</h2>
          <p className={`${hub.muted} text-sm`}>@{creator.username}</p>
        </div>
        {creator.submitted_at && (
          <time className={`${hub.muted} text-sm`} dateTime={creator.submitted_at}>
            {new Date(creator.submitted_at).toLocaleString(es ? "es-MX" : "en-US", { dateStyle: "medium", timeStyle: "short" })}
          </time>
        )}
      </div>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {facts.map(([name, text]) => (
          <div key={name}><dt className={hub.overline}>{name}</dt><dd className="break-words">{text}</dd></div>
        ))}
        <div className="sm:col-span-2">
          <dt className={hub.overline}>Bio</dt><dd className="whitespace-pre-line break-words">{creator.bio}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className={hub.overline}>{es ? "Cuentas" : "Accounts"}</dt>
          <dd className="flex flex-wrap gap-x-4 gap-y-1">
            {creator.social_accounts.map(({ id, platform, handle, url }) => (
              <a key={id} href={url} target="_blank" rel="noreferrer" className={hub.textLink}>
                {platforms[platform as Platform]?.name ?? platform} @{handle}
                <span className="sr-only">{es ? " (se abre en una pestaña nueva)" : " (opens in a new tab)"}</span>
              </a>
            ))}
          </dd>
        </div>
        {creator.review_note && (
          <div className="sm:col-span-2">
            <dt className={hub.overline}>{es ? "Motivo del rechazo anterior" : "Reason of the previous rejection"}</dt>
            <dd className="whitespace-pre-line break-words">{creator.review_note}</dd>
          </div>
        )}
      </dl>
      <section className="grid gap-3" aria-label={es ? "Videos de prueba" : "Test videos"}>
        <h3 className={hub.overline}>{es ? "Videos de prueba" : "Test videos"}</h3>
        {creator.academy_certified_at && <p className="text-sm">{es ? "Tiene el certificado de la academia." : "Has the academy certificate."}</p>}
        {creator.test_videos.map(({ position }) => (
          <div key={position} className="grid gap-1 text-sm">
            <span>Video {position}</span>
            <VideoViewer path={`/api/v1/admin/creators/${creator.id}/test-videos/${position}/video`} es={es}
              label={es ? `Video de prueba ${position} de ${creator.display_name}` : `Test video ${position} of ${creator.display_name}`} />
          </div>
        ))}
      </section>
      <DecisionForm creator={creator} es={es} onDecided={onDecided} />
    </>
  );
}

function DecisionForm({ creator, es, onDecided }: { creator: AdminCreator; es: boolean; onDecided: () => Promise<unknown> }) {
  const noteId = useId();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const text = (code: string) => (errors[code] ?? errors.internal)[es ? 1 : 0];

  async function decide(action: "approve" | "reject") {
    if (busy) return;
    if (action === "reject" && !note.trim()) return setError("note_required");
    const name = creator.display_name;
    if (!window.confirm(action === "approve"
      ? es ? `¿Aprobar a ${name}? Podrá postularse a campañas.` : `Approve ${name}? They will be able to apply to campaigns.`
      : es ? `¿Rechazar el perfil de ${name}? Leerá tu nota y podrá volver a enviarlo.` : `Reject the profile of ${name}? They will read your note and can send it again.`)) return;
    setError(null);
    setBusy(true);
    const { data, code = "internal" } = await callApi<AdminCreator>(`/api/v1/admin/creators/${creator.id}/${action}`,
      { review_note: note.trim() }).catch(failed);
    if (data) toast.success(action === "approve" ? (es ? "Creadora aprobada." : "Creator approved.") : es ? "Perfil rechazado." : "Profile rejected.");
    const outdated = code === "creator_not_in_review" || code === "creator_not_found";
    if (!data && outdated) toast.error(text(code));
    if (data || outdated) await onDecided().catch(() => {});
    else setError(code);
    setBusy(false);
  }

  return (
    <form className="grid gap-3" onSubmit={(event) => event.preventDefault()} aria-busy={busy} noValidate>
      {error && <Alert tone="error">{text(error)}</Alert>}
      <label className={hub.field} htmlFor={noteId}>
        <span>{es ? "Nota de la revisión" : "Review note"}</span>
        <textarea id={noteId} rows={3} value={note} disabled={busy} maxLength={reviewNoteMax} aria-describedby={`${noteId}-hint`}
          aria-invalid={error === "note_required" || error === "invalid_review_note" || undefined}
          onChange={(event) => { setNote(event.target.value); setError(null); }} />
        <span id={`${noteId}-hint`} className={hub.hint}>
          {es ? "Obligatoria para rechazar: la Creadora la lee. Si apruebas, es opcional y solo la ve el equipo."
            : "Required to reject: the creator reads it. If you approve, it is optional and only the team sees it."}
        </span>
      </label>
      <div className={hub.actions}>
        <button type="button" className={hub.primaryBtn} disabled={busy} onClick={() => decide("approve")}>{es ? "Aprobar" : "Approve"}</button>
        <button type="button" className={hub.ghostBtn} disabled={busy} onClick={() => decide("reject")}>{es ? "Rechazar" : "Reject"}</button>
      </div>
    </form>
  );
}
