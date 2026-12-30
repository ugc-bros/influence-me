"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Field, TextField } from "@/components/Fields";
import { Alert, OnsetButton } from "@/components/ui";
import { callApi } from "@/lib/api-client";
import { businessDay } from "@/lib/canvas-deliverables";
import type { Contract } from "@/lib/contract-view";
import { platforms, type Text } from "@/lib/creator-onboarding";
import {
  DeliverableError,
  recordPublication,
  type DeliverableRow,
} from "@/lib/deliverable-client";
import { useLocale } from "@/lib/i18n";
import {
  postOf,
  publicationPlatforms,
  type PublicationPlatform,
} from "@/lib/publication-link";
import hub from "./brand/hub.module.css";
import styles from "./ContractDeliverables.module.css";

type SocialAccount = {
  id: string;
  platform: string;
  handle: string;
  url: string;
  verification: string;
};

type Account = SocialAccount & { platform: PublicationPlatform };
type FieldName = "account" | "link" | "published_at" | "form";

const isPublicationPlatform = (value: string): value is PublicationPlatform =>
  (publicationPlatforms as string[]).includes(value);

const failed = () => ({ data: undefined, code: "internal" });

const errors: Record<string, Text> = {
  choose_account: [
    "Choose the social account where it was published.",
    "Elige la cuenta social donde se publicó.",
  ],
  choose_link: ["Paste the link to the video.", "Pega el enlace del video."],
  invalid_link: [
    "That is not a link to a video on TikTok, Instagram or YouTube. It must start with https://.",
    "Ese no es un enlace a un video de TikTok, Instagram o YouTube. Debe empezar con https://.",
  ],
  link_without_id: [
    "That is a short, share or profile link. Open the video in your browser and copy the full address from the address bar.",
    "Ese es un enlace corto, de compartir o de perfil. Abre el video en tu navegador y copia la dirección completa de la barra de direcciones.",
  ],
  choose_date: ["Choose when it was published.", "Elige cuándo se publicó."],
  future_date: ["The date cannot be in the future.", "La fecha no puede ser futura."],
  before_contract: [
    "The date cannot be before the Contract started.",
    "La fecha no puede ser anterior al inicio del Contrato.",
  ],
  invalid_social_account_id: [
    "That social account is not available. Choose another.",
    "Esa cuenta social no está disponible. Elige otra.",
  ],
  invalid_platform: [
    "The chosen account is not from the network of this link.",
    "La cuenta elegida no es de la red de este enlace.",
  ],
  invalid_url: [
    "Paste the link to the video on TikTok, Instagram or YouTube. It must start with https://.",
    "Pega el enlace del video en TikTok, Instagram o YouTube. Debe empezar con https://.",
  ],
  invalid_external_post_id: [
    "We could not read the video id from that link. Open the video in your browser and copy the address.",
    "No pudimos leer el identificador del video en ese enlace. Abre el video en tu navegador y copia la dirección.",
  ],
  invalid_published_at: [
    "Check the date: it cannot be in the future or before the Contract started.",
    "Revisa la fecha: no puede ser futura ni anterior al inicio del Contrato.",
  ],
  deliverable_not_found: [
    "We could not find this Deliverable.",
    "No encontramos esta Entrega.",
  ],
  deliverable_already_published: [
    "This Deliverable already has a Publication. We refreshed the list.",
    "Esta Entrega ya tiene una Publicación. Actualizamos la lista.",
  ],
  deliverable_not_open: [
    "This Deliverable does not take a Publication now. We refreshed the list.",
    "Esta Entrega no admite una Publicación ahora. Actualizamos la lista.",
  ],
  post_already_recorded: [
    "That video is already recorded on another Deliverable.",
    "Ese video ya está registrado en otra Entrega.",
  ],
  unauthenticated: [
    "Sign in again to continue.",
    "Inicia sesión de nuevo para continuar.",
  ],
  internal: [
    "Something failed on our side. Try again.",
    "Algo falló de nuestro lado. Inténtalo de nuevo.",
  ],
};

const errorField: Record<string, FieldName> = {
  choose_account: "account",
  invalid_social_account_id: "account",
  invalid_platform: "account",
  choose_link: "link",
  invalid_link: "link",
  link_without_id: "link",
  link_platform_mismatch: "link",
  invalid_url: "link",
  invalid_external_post_id: "link",
  post_already_recorded: "link",
  choose_date: "published_at",
  future_date: "published_at",
  before_contract: "published_at",
  invalid_published_at: "published_at",
  deliverable_not_found: "form",
  deliverable_already_published: "form",
  deliverable_not_open: "form",
  unauthenticated: "form",
  internal: "form",
};

function errorMessage(
  code: string,
  es: boolean,
  parsed: ReturnType<typeof postOf>,
  account: PublicationPlatform | null,
) {
  if (code === "link_platform_mismatch" && parsed && account) {
    const from = platforms[parsed.platform].name;
    const to = platforms[account].name;
    return es
      ? `Este enlace es de ${from}, pero la cuenta elegida es de ${to}.`
      : `This link is from ${from}, but the selected account is from ${to}.`;
  }
  return (errors[code] ?? errors.internal)[es ? 1 : 0];
}

type ValidInput = {
  social_account_id: string;
  platform: PublicationPlatform;
  url: string;
  published_at: string;
};

/** Lets the Creator record the Publication of a pending Canvas Deliverable. */
export function RecordPublication({
  deliverable,
  contract,
  onSaved,
}: {
  deliverable: DeliverableRow;
  contract: Contract;
  onSaved: () => Promise<unknown>;
}) {
  const es = useLocale()[0] === "es";
  const formId = useId();
  const titleId = `${formId}-title`;
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [accountId, setAccountId] = useState("");
  const [link, setLink] = useState("");
  const [publishedAt, setPublishedAt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const savingRef = useRef(false);
  const wasOpen = useRef(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const accountsQuery = useQuery({
    queryKey: ["creator-social-accounts"],
    queryFn: () =>
      callApi<{ social_accounts: SocialAccount[] }>("/api/v1/me/creator").catch(failed),
    enabled: open,
    // Read again after editing the accounts or changing session.
    staleTime: 0,
    gcTime: 0,
  });
  const loaded = accountsQuery.data?.data;
  const accounts = (loaded?.social_accounts ?? []).filter(
    (item): item is Account => isPublicationPlatform(item.platform),
  );
  const account = accounts.find((item) => item.id === accountId);
  const trimmedLink = link.trim();
  const parsedLink = trimmedLink ? postOf(trimmedLink) : null;
  const linkProblem = !trimmedLink
    ? null
    : !parsedLink
      ? "invalid_link"
      : account && parsedLink.platform !== account.platform
        ? "link_platform_mismatch"
        : parsedLink.id === null
          ? "link_without_id"
          : null;
  const linkHint = linkProblem
    ? errorMessage(linkProblem, es, parsedLink, account?.platform ?? null)
    : es
      ? "Enlace de un video de TikTok, Instagram o YouTube."
      : "Link to a video on TikTok, Instagram or YouTube.";
  const startsOn = new Date(contract.starts_on).toLocaleDateString(es ? "es-MX" : "en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const dateHint = es
    ? `En tu hora local, desde el inicio del Contrato: ${startsOn}.`
    : `In your local time, from the start of the Contract: ${startsOn}.`;
  const errorName: FieldName | null = error ? (errorField[error] ?? "form") : null;
  const textOf = (code: string | null) =>
    code ? errorMessage(code, es, parsedLink, account?.platform ?? null) : "";
  const accountError = errorName === "account" ? textOf(error) : undefined;
  const linkError = errorName === "link" ? textOf(error) : undefined;
  const dateError = errorName === "published_at" ? textOf(error) : undefined;
  const formError = errorName === "form" ? textOf(error) : undefined;

  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      const first = formRef.current?.querySelector<HTMLElement>("select, input, button");
      (first ?? formRef.current)?.focus();
    } else if (wasOpen.current) {
      wasOpen.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!attempts) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [attempts]);

  function clearError(field: "link" | "published_at") {
    setError((current) => {
      if (!current) return null;
      return (errorField[current] ?? "form") === field ? null : current;
    });
  }

  function chooseAccount(value: string) {
    setAccountId(value);
    setError((current) => {
      if (!current) return null;
      const where = errorField[current] ?? "form";
      return where === "account" || current === "link_platform_mismatch" ? null : current;
    });
  }

  function close() {
    setError(null);
    setOpen(false);
  }

  function validate(): { code: string } | { input: ValidInput } {
    if (!account) return { code: "choose_account" };
    if (!trimmedLink) return { code: "choose_link" };
    if (!parsedLink) return { code: "invalid_link" };
    if (parsedLink.platform !== account.platform) return { code: "link_platform_mismatch" };
    if (!parsedLink.id) return { code: "link_without_id" };
    if (!publishedAt) return { code: "choose_date" };
    const date = new Date(publishedAt);
    if (Number.isNaN(date.getTime())) return { code: "choose_date" };
    if (date.getTime() > Date.now()) return { code: "future_date" };
    if (businessDay(date) < contract.starts_on) return { code: "before_contract" };
    return {
      input: {
        social_account_id: account.id,
        platform: account.platform,
        url: trimmedLink,
        published_at: date.toISOString(),
      },
    };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    const checked = validate();
    if ("code" in checked) {
      setError(checked.code);
      setAttempts((count) => count + 1);
      return;
    }
    setError(null);
    savingRef.current = true;
    setSaving(true);
    try {
      await recordPublication(deliverable.id, checked.input);
    } catch (failure) {
      const code = failure instanceof DeliverableError ? failure.code : "internal";
      setError(code);
      if ((errorField[code] ?? "form") !== "form") setAttempts((count) => count + 1);
      if (code === "deliverable_already_published" || code === "deliverable_not_open") {
        // The list is stale. Refresh it without losing the message if this form unmounts.
        toast.error(errorMessage(code, es, parsedLink, account?.platform ?? null));
        await onSaved().catch(() => {});
      }
      return;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
    toast.success(es ? "Publicación registrada." : "Publication recorded.");
    setAccountId("");
    setLink("");
    setPublishedAt("");
    setError(null);
    setAttempts(0);
    setOpen(false);
    await onSaved().catch(() => {});
  }

  return (
    <div className={styles.decisionForm}>
      <div className={styles.uploadActions}>
        <button
          ref={triggerRef}
          type="button"
          className={hub.primaryBtn}
          aria-expanded={open}
          aria-controls={open ? formId : undefined}
          disabled={saving}
          onClick={() => (open ? close() : setOpen(true))}
        >
          {open
            ? es
              ? "Ocultar formulario"
              : "Hide form"
            : es
              ? "Registrar publicación"
              : "Record publication"}
        </button>
      </div>

      {open && (
        <form
          ref={formRef}
          id={formId}
          tabIndex={-1}
          className={styles.decisionForm}
          aria-labelledby={titleId}
          onSubmit={submit}
          noValidate
        >
          <p id={titleId} className={styles.overline}>
            {es ? "Publicación" : "Publication"}
          </p>
          {formError && <Alert tone="error">{formError}</Alert>}
          {loaded ? (
            accounts.length ? (
              <>
                <Field
                  label={es ? "Cuenta social" : "Social account"}
                  error={accountError}
                >
                  {(props) => (
                    <select
                      {...props}
                      aria-required
                      value={account ? accountId : ""}
                      disabled={saving}
                      onChange={(event) => chooseAccount(event.target.value)}
                    >
                      <option value="">
                        {es ? "Elige una cuenta" : "Choose an account"}
                      </option>
                      {accounts.map((item) => (
                        <option key={item.id} value={item.id}>
                          {`${platforms[item.platform].name} · @${item.handle}`}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <TextField
                  label={es ? "Enlace del video" : "Video link"}
                  type="url"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="https://..."
                  aria-required
                  value={link}
                  onValue={(value) => {
                    setLink(value);
                    clearError("link");
                  }}
                  hint={linkHint}
                  error={linkError}
                  disabled={saving}
                />
                <TextField
                  label={es ? "Publicado el" : "Published at"}
                  type="datetime-local"
                  aria-required
                  value={publishedAt}
                  onValue={(value) => {
                    setPublishedAt(value);
                    clearError("published_at");
                  }}
                  hint={dateHint}
                  error={dateError}
                  disabled={saving}
                />
                <div className={styles.decisionActions}>
                  <OnsetButton type="submit" variant="primary" size="md" disabled={saving}>
                    <span>
                      {saving
                        ? es
                          ? "Guardando..."
                          : "Saving..."
                        : es
                          ? "Guardar publicación"
                          : "Save publication"}
                    </span>
                  </OnsetButton>
                  <OnsetButton
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={saving}
                    onClick={close}
                  >
                    <span>{es ? "Cancelar" : "Cancel"}</span>
                  </OnsetButton>
                </div>
              </>
            ) : (
              <div className={styles.field}>
                <p role="status" className={styles.note}>
                  {es
                    ? "Necesitas una cuenta de TikTok, Instagram o YouTube para registrar una Publicación. Las cuentas de Facebook no cuentan. Agrega o edita tus cuentas en tu perfil."
                    : "You need a TikTok, Instagram or YouTube account to record a Publication. Facebook accounts do not count. Add or edit your accounts in your profile."}
                </p>
                <Link href="/onboarding?role=creator" className={hub.textLink}>
                  {es ? "Editar tus cuentas sociales" : "Edit your social accounts"}
                </Link>
              </div>
            )
          ) : accountsQuery.data === undefined || accountsQuery.isFetching ? (
            <p role="status" className={styles.note}>
              {es ? "Cargando tus cuentas sociales..." : "Loading your social accounts..."}
            </p>
          ) : (
            <>
              <Alert tone="error">
                {es
                  ? "No pudimos cargar tus cuentas sociales."
                  : "We could not load your social accounts."}
              </Alert>
              <div className={styles.decisionActions}>
                <button
                  type="button"
                  className={hub.textLink}
                  onClick={() => void accountsQuery.refetch()}
                >
                  {es ? "Reintentar" : "Try again"}
                </button>
              </div>
            </>
          )}
        </form>
      )}
    </div>
  );
}

