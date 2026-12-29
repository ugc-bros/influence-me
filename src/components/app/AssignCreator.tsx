"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, UserPlus } from "lucide-react";
import { initialsOf, nicheOptions } from "@/app/onboarding/creator-options";
import { TierBadge } from "@/components/UiBadges";
import { callApi } from "@/lib/api-client";
import type { Brand } from "@/lib/brand-form";
import type { Campaign } from "@/lib/campaigns";
import { useLocale } from "@/lib/i18n";
import type { ListedCreator } from "@/lib/listed-creators";
import type { Account } from "@/lib/use-account";
import { Alert, OnsetButton, OnsetButtonLink } from "@/components/ui";
import styles from "./AssignCreator.module.css";

type Found =
  | { creators: ListedCreator[]; failed?: undefined }
  | { creators?: undefined; failed: true };

function refusal(code: string, es: boolean) {
  if (code === "already_assigned") return es ? "ya tiene este brief." : "already has this brief.";
  if (code === "creator_not_found") return es ? "ya no está disponible." : "is no longer available.";
  return es ? "no lo recibió. Inténtalo de nuevo." : "did not get it. Try again.";
}

// Sends a saved brief to one or more creators, chosen from a list. Only a
// signed-in brand can send it; the creator then uploads in the private
// assignment workspace.
export function AssignCreator({
  account,
  campaign,
}: {
  account: Account;
  campaign: Campaign;
}) {
  const [locale] = useLocale();
  const es = locale === "es";
  const signedIn = account.kind === "signed-in";
  const [brandId, setBrandId] = useState<string | null>(); // null when they have no brand
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<Found>();
  const [chosen, setChosen] = useState<ListedCreator[]>([]);
  const [sent, setSent] = useState<ListedCreator[]>([]);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<{ name: string; code: string }[]>([]);
  const [attempt, setAttempt] = useState(0);
  // They take the focus when the button that had it goes away.
  const listStatus = useRef<HTMLParagraphElement>(null);
  const result = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!signedIn) return;
    let current = true;
    callApi<{ brands: Brand[] }>("/api/v1/me/brands")
      .catch(() => ({ data: undefined }))
      .then(({ data }) => {
        if (!current) return;
        if (!data) return setFound({ failed: true });
        const brand = data.brands.find(({ role }) => role === "owner") ?? data.brands[0];
        setBrandId(brand?.id ?? null);
      });
    return () => {
      current = false;
    };
  }, [signedIn, attempt]);

  useEffect(() => {
    if (!brandId) return;
    let current = true;
    const timer = setTimeout(
      () => {
        const query = new URLSearchParams({ search, campaign_id: campaign.id });
        callApi<{ creators: ListedCreator[] }>(`/api/v1/brands/${brandId}/creators?${query}`)
          .catch(() => ({ data: undefined }))
          .then(({ data }) => {
            if (current) setFound(data ?? { failed: true });
          });
      },
      search ? 250 : 0,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [brandId, campaign.id, search, attempt]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy || !chosen.length) return;
    setBusy(true);
    // Cleared first, so that a repeated error is announced again.
    setRefused([]);
    setSent([]);
    result.current?.focus();
    const done: ListedCreator[] = [];
    const failed: typeof refused = [];
    // One at a time: when one fails, the others still get the brief.
    for (const creator of chosen) {
      const { data, code } = await callApi<{ id: string }>(
        `/api/v1/brands/${brandId}/assignments`,
        { campaign_id: campaign.id, creator_id: creator.id },
      ).catch(() => ({ data: undefined, code: "internal" }));
      if (data) done.push(creator);
      else failed.push({ name: creator.display_name, code });
    }
    setBusy(false);
    setRefused(failed);
    setSent(done);
    setChosen(chosen.filter((creator) => !done.includes(creator)));
    // The list says again who has the brief.
    setAttempt(attempt + 1);
  }

  const namesOf = (creators: ListedCreator[]) =>
    new Intl.ListFormat(locale).format(creators.map(({ display_name }) => display_name));

  const head = (
    <div className={styles.head}>
      <span className={styles.icon} aria-hidden="true">
        <UserPlus size={17} />
      </span>
      <div>
        <h2>{es ? "Enviar a creadores" : "Send to creators"}</h2>
        <p>
          {es
            ? "Verán una copia de este brief. Tu presupuesto sigue privado."
            : "They will see a copy of this brief. Your budget stays private."}
        </p>
      </div>
    </div>
  );

  if (!signedIn) {
    return (
      <section className={styles.card}>
        {head}
        <p className={styles.note}>
          {es
            ? "En la demo el brief solo se guarda en este navegador. Para enviarlo a un creador, entra con una cuenta de marca."
            : "In the demo this brief lives only in this browser. Sign in with a brand account to send it to a creator."}
        </p>
      </section>
    );
  }
  if (brandId === null) {
    return (
      <section className={styles.card}>
        {head}
        <p className={styles.note}>
          {es ? "Crea tu marca para elegir creadores." : "Create your brand to choose creators."}
        </p>
        <OnsetButtonLink href="/onboarding?role=brand" fullWidth>
          {es ? "Crear tu marca" : "Create your brand"}
        </OnsetButtonLink>
      </section>
    );
  }

  return (
    <section className={styles.card}>
      {head}
      <form onSubmit={send} className={styles.form}>
        <input
          type="search"
          aria-label={es ? "Buscar creadores por nombre o usuario" : "Search creators by name or username"}
          placeholder={es ? "Nombre o usuario" : "Name or username"}
          autoComplete="off"
          maxLength={80}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            // Enter searches; it must not send the brief.
            if (event.key === "Enter") event.preventDefault();
          }}
          className={styles.input}
        />
        {/* Always mounted: a screen reader can miss a status that arrives with its text. */}
        <p
          ref={listStatus}
          role="status"
          tabIndex={-1}
          className={found?.failed || found?.creators.length ? "sr-only" : styles.note}
        >
          {!found
            ? es ? "Cargando creadores..." : "Loading creators..."
            : found.creators && (found.creators.length === 1
              ? es ? "1 creador" : "1 creator"
              : found.creators.length
              ? `${found.creators.length} ${es ? "creadores" : "creators"}`
              : search
                ? es ? "Ningún creador coincide con tu búsqueda." : "No creators match your search."
                : es ? "Todavía no hay creadores disponibles." : "No creators are available yet.")}
        </p>
        {found?.failed && (
          <>
            <Alert tone="error">
              {es ? "No pudimos cargar los creadores." : "We could not load the creators."}
            </Alert>
            <OnsetButton
              type="button"
              variant="secondary"
              onClick={() => {
                listStatus.current?.focus();
                setFound(undefined);
                setAttempt(attempt + 1);
              }}
            >
              {es ? "Reintentar" : "Try again"}
            </OnsetButton>
          </>
        )}
        {found?.creators && (
          <fieldset disabled={busy} className={styles.creators}>
            <legend className="sr-only">{es ? "Creadores" : "Creators"}</legend>
            {found.creators.map((creator) => (
              <label key={creator.id} className={styles.creator}>
                <span className={styles.avatar} aria-hidden="true">
                  {initialsOf(creator.display_name)}
                </span>
                <span className={styles.creatorText}>
                  <span className={styles.creatorName}>
                    <strong>{creator.display_name}</strong>
                    <TierBadge tier={creator.level} />
                  </span>
                  <span>@{creator.username}</span>
                  <span>
                    {(es
                      ? creator.niches.map(({ name }) => name)
                      : nicheOptions(creator.niches).map(([, name]) => name)
                    ).join(", ")}
                  </span>
                </span>
                {creator.assigned ? (
                  <span className={styles.success}>{es ? "Enviado" : "Sent"}</span>
                ) : (
                  <input
                    type="checkbox"
                    checked={chosen.some(({ id }) => id === creator.id)}
                    onChange={(event) => {
                      setRefused([]);
                      setSent([]);
                      setChosen(
                        event.target.checked
                          ? [...chosen, creator]
                          : chosen.filter(({ id }) => id !== creator.id),
                      );
                    }}
                  />
                )}
              </label>
            ))}
          </fieldset>
        )}
        <div ref={result} tabIndex={-1} className={styles.result}>
          <div role="status">
            {busy && <span className="sr-only">{es ? "Enviando..." : "Sending..."}</span>}
            {sent.length > 0 && (
              <p className={styles.success}>
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>
                  {es ? "Brief compartido con" : "Brief shared with"} {namesOf(sent)}.
                </span>
              </p>
            )}
          </div>
          {refused.map(({ name, code }) => (
            <Alert key={name} tone="error">
              {name} {refusal(code, es)}
            </Alert>
          ))}
        </div>
        {chosen.length > 0 && (
          <>
            <p className={styles.note}>{namesOf(chosen)}</p>
            <OnsetButton type="submit" fullWidth disabled={busy}>
              {busy
                ? es ? "Enviando..." : "Sending..."
                : `${es ? "Enviar" : "Send"} (${chosen.length})`}
            </OnsetButton>
          </>
        )}
      </form>
      <Link
        className={styles.textLink}
        href="/app/brand/reviews"
        transitionTypes={["nav-forward"]}
      >
        <span>{es ? "Ver entregas en Revisiones" : "See submissions in Reviews"}</span>
        <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </section>
  );
}
