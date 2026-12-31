"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Check, Circle, UploadCloud } from "lucide-react";
import hub from "@/components/app/brand/hub.module.css";
import { Alert } from "@/components/ui";
import { callApi } from "@/lib/api-client";
import { missingSteps, type Draft, type Text } from "@/lib/creator-onboarding";
import type { CreatorReview as Review } from "@/lib/creator-review-view";
import { DeliverableError, uploadFile } from "@/lib/deliverable-client";
import { useLocale } from "@/lib/i18n";
import { bytes, mediaType } from "@/lib/video";
import { Loading } from "./CreatorParts";

const failed = () => ({ data: undefined, code: "internal" });

const sampleBrief: Text = [
  "Pick something you already use at home. In 15 to 30 seconds, vertical: open with a hook, show how you use it and close by saying who you would recommend it to. Speak to the camera, with good light and clear audio.",
  "Elige algo que ya uses en casa. En 15 a 30 segundos, en vertical: abre con un gancho, enseña cómo lo usas y cierra diciendo a quién se lo recomiendas. Habla a la cámara, con buena luz y audio claro.",
];

const errors: Record<string, Text> = {
  invalid_video_file: ["Choose an MP4, MOV, M4V or WebM video up to 100 MiB.", "Elige un video MP4, MOV, M4V o WebM de hasta 100 MiB."],
  invalid_file: ["That file is damaged or is not a video.", "Ese archivo está dañado o no es un video."],
  creator_not_onboarding: ["Your profile was already sent.", "Tu perfil ya se había enviado."],
  profile_incomplete: ["Complete every step of your profile first.", "Completa primero todos los pasos de tu perfil."],
  identity_not_verified: ["Finish your payout account first.", "Termina primero tu cuenta de pago."],
  test_video_missing: ["Upload your test video first.", "Sube primero tu video de prueba."],
  unauthenticated: ["Your session has ended. Sign in again.", "Tu sesión terminó. Vuelve a entrar."],
  internal: ["Something failed on our side. Try again.", "Algo falló de nuestro lado. Inténtalo de nuevo."],
};

/** The last step of the sign-up: the test video, sending the profile and what the Admin decided. */
export function CreatorReview({ userId, draft }: { userId: string; draft: Draft }) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const [busy, setBusy] = useState<number | "submit" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["creator-review", userId],
    queryFn: () => callApi<Review>("/api/v1/me/creator/review").catch(failed),
    staleTime: 0,
    gcTime: 0,
  });
  const review = data?.data;
  if (!review) {
    return <Loading code={isFetching ? undefined : data?.code} what={["your review", "tu revisión"]} onRetry={() => refetch()} />;
  }

  async function run(what: number | "submit", work: () => Promise<string | undefined>) {
    if (busy !== null) return;
    setBusy(what);
    setError(null);
    const code = await work().catch((e) => (e instanceof DeliverableError ? e.code : "internal"));
    // Also after a refusal: another tab may have changed it.
    await refetch();
    setError(code ?? null);
    setBusy(null);
  }

  const upload = (position: number, file: File) => run(position, async () => {
    if (!mediaType.safeParse(file.type).success || !bytes.safeParse(file.size).success) return "invalid_video_file";
    const video_asset_id = await uploadFile({ purpose: "test_video" }, file);
    return (await callApi(`/api/v1/me/test-videos/${position}`, { video_asset_id }, "PUT")).code;
  });
  const submit = () => run("submit", async () => (await callApi("/api/v1/me/creator/submit-for-review", undefined, "POST")).code);

  const title = es ? "Revisión de tu perfil" : "Your profile review";
  if (review.status !== "onboarding") {
    const message: Partial<Record<Review["status"], Text>> = {
      in_review: ["We are reviewing your profile and your test video. You will see the result here.",
        "Estamos revisando tu perfil y tu video de prueba. Aquí verás el resultado."],
      active: ["Your profile is approved. You can apply to campaigns now.", "Tu perfil está aprobado. Ya puedes postularte a campañas."],
    };
    return (
      <section className={hub.card} aria-label={title}>
        <h2>{title}</h2>
        <Alert tone={review.status === "active" ? "success" : review.status === "in_review" ? "info" : "warning"}>
          {(message[review.status] ?? ["Your profile is suspended.", "Tu perfil está suspendido."])[lang]}
        </Alert>
        {review.status === "active" && (
          <Link href="/app/creator/opportunities" className={hub.textLink}>{es ? "Ver campañas" : "See campaigns"}</Link>
        )}
      </section>
    );
  }

  const uploaded = (position: number) => review.test_videos.some((video) => video.position === position);
  const complete = missingSteps(draft).length === 0;
  const identified = review.identity_verified_at !== null;
  const filmed = uploaded(1) || review.academy_certified_at !== null;
  return (
    <section className={hub.card} aria-label={title}>
      <h2>{title}</h2>
      {review.review_note && (
        <Alert tone="warning">
          <strong>{es ? "Tu perfil necesita cambios" : "Your profile needs changes"}</strong>
          <p className="whitespace-pre-line break-words">{review.review_note}</p>
        </Alert>
      )}
      <ul className="grid gap-4 text-sm">
        <Requirement done={complete} es={es} name={es ? "Perfil completo" : "Complete profile"}>
          {!complete && <p className={hub.muted}>{es ? "Arriba dice qué te falta. Los datos fiscales son opcionales." : "What is missing is listed above. Tax details are optional."}</p>}
        </Requirement>
        <Requirement done={identified} es={es} name={es ? "Identidad validada" : "Verified identity"}>
          {!identified && (
            <>
              <p className={hub.muted}>
                {es ? "Se valida cuando Stripe activa tu cuenta de pago. Por ahora solo hay cuentas en México." : "It is verified when Stripe activates your payout account. For now, accounts are only for Mexico."}
              </p>
              <Link href="/app/creator/earnings" className={hub.textLink}>{es ? "Abrir mi cuenta de pago" : "Open my payout account"}</Link>
            </>
          )}
        </Requirement>
        <Requirement done={filmed} es={es} name={es ? "Video de prueba" : "Test video"}>
          <p className={hub.muted}>{sampleBrief[lang]}</p>
          <div className={hub.actions}>
            {[1, 2].map((position) => (
              <UploadButton key={position} disabled={busy !== null} onFile={(file) => upload(position, file)}
                primary={position === 1 && !filmed}
                label={busy === position ? (es ? "Subiendo..." : "Uploading...")
                  : uploaded(position) ? (es ? `Reemplazar video ${position}` : `Replace video ${position}`)
                    : position === 1 ? (es ? "Subir video" : "Upload video")
                      : es ? "Agregar un segundo video (opcional)" : "Add a second video (optional)"} />
            ))}
          </div>
        </Requirement>
      </ul>
      {error && <Alert tone="error">{(errors[error] ?? errors.internal)[lang]}</Alert>}
      <div className={hub.actions}>
        <button type="button" className={hub.primaryBtn} onClick={submit} disabled={busy !== null || !complete || !identified || !filmed}>
          {busy === "submit" ? (es ? "Enviando..." : "Sending...")
            : review.review_note ? (es ? "Volver a enviar a revisión" : "Send for review again") : es ? "Enviar a revisión" : "Send for review"}
        </button>
      </div>
    </section>
  );
}

function Requirement({ done, name, es, children }: { done: boolean; name: string; es: boolean; children?: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className={done ? "text-action" : hub.muted}>
        {done ? <Check size={18} aria-hidden="true" /> : <Circle size={18} aria-hidden="true" />}
      </span>
      <div className="grid min-w-0 gap-1">
        <strong>{name}<span className="sr-only">{done ? (es ? ": listo" : ": done") : es ? ": pendiente" : ": pending"}</span></strong>
        {children}
      </div>
    </li>
  );
}

function UploadButton({ label, primary, disabled, onFile }: {
  label: string; primary: boolean; disabled: boolean; onFile: (file: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={input} type="file" accept={mediaType.options.join(",")} hidden aria-label={label}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ""; // The same file can be chosen again after an error.
          if (file) onFile(file);
        }} />
      <button type="button" className={primary ? hub.primaryBtn : hub.ghostBtn} disabled={disabled} onClick={() => input.current?.click()}>
        <UploadCloud size={15} aria-hidden="true" />{label}
      </button>
    </>
  );
}
