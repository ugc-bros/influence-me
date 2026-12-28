"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { loadPublicProfile, savePublicProfile } from "@/app/onboarding/creator-api";
import { AboutFields, IdentityFields, Problem } from "@/app/onboarding/CreatorFields";
import { Loading } from "@/app/onboarding/CreatorParts";
import { emptyDraft, isChanged, profileErrorsOf, refusalOf, type Draft, type Errors } from "@/lib/creator-onboarding";
import { useLocale } from "@/lib/i18n";
import type { Account } from "@/lib/use-account";
import hub from "./brand/hub.module.css";

type Mine = Awaited<ReturnType<typeof loadPublicProfile>>;

/** The public profile of a signed-in creator. */
export function useCreator(account: Account) {
  const queryClient = useQueryClient();
  const userId = account.kind === "signed-in" ? account.id : null;
  const queryKey = ["creator", userId];
  const { data, isFetching, refetch } = useQuery({
    queryKey,
    queryFn: () => loadPublicProfile().catch((): Mine => ({ code: "internal" })),
    enabled: userId !== null,
    // Read again on each visit, but never while someone is writing.
    staleTime: Infinity,
    gcTime: 0,
  });
  return {
    creator: data?.data,
    code: account.kind === "error" ? "session" : isFetching ? undefined : data?.code,
    // A session that failed is only checked again with the page.
    onRetry: () => { if (userId) refetch(); else window.location.reload(); },
    onSaved: (saved: Draft) => queryClient.setQueryData<Mine>(queryKey, { data: saved }),
  };
}

/** The profile of a signed-in creator. Unlike the demo's, there is one and it is saved in the API. */
export function CreatorProfileCard({ account }: { account: Account }) {
  const es = useLocale()[0] === "es";
  const { creator, code, onRetry, onSaved } = useCreator(account);

  return (
    <section className={hub.card} aria-label={es ? "Tu perfil" : "Your profile"}>
      <div className={hub.cardHead}>
        <h2>{es ? "Tu perfil" : "Your profile"}</h2>
      </div>
      {creator && <ProfileForm initial={{ ...emptyDraft, ...creator }} onSaved={onSaved} />}
      {!creator && code === "not_creator" && (
        <>
          <p className={hub.muted}>{es ? "Esta cuenta todavía no tiene un perfil de creador." : "This account does not have a creator profile yet."}</p>
          <Link href="/onboarding?role=creator" className={hub.textLink}>{es ? "Crear tu perfil" : "Create your profile"}</Link>
        </>
      )}
      {!creator && code !== "not_creator" && (
        <Loading code={code} what={["your profile", "tu perfil"]} onRetry={onRetry} />
      )}
    </section>
  );
}

function ProfileForm({ initial, onSaved }: { initial: Draft; onSaved: (saved: Draft) => void }) {
  const es = useLocale()[0] === "es";
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [attempts, setAttempts] = useState(0);
  const [busy, setBusy] = useState(false);
  const element = useRef<HTMLFormElement>(null);
  const changed = isChanged("profile", draft, saved) || isChanged("about", draft, saved);

  useEffect(() => {
    if (attempts) element.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [attempts]);

  function update(changes: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...changes }));
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([name]) => name !== "form" && !(name in changes))));
  }

  function refuse(found: Errors) {
    setErrors(found);
    setAttempts(attempts + 1);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !changed) return;
    const invalid = profileErrorsOf(draft);
    if (Object.keys(invalid).length) return refuse(invalid);

    setBusy(true);
    const { data, code } = await savePublicProfile(draft);
    setBusy(false);
    if (!data) return refuse(refusalOf("profile", code));

    const stored = { ...draft, ...data };
    setErrors({});
    setSaved(stored);
    setDraft(stored);
    onSaved(stored);
    toast.success(es ? "Perfil guardado" : "Profile saved");
  }

  return (
    <form ref={element} onSubmit={submit} noValidate>
      <fieldset disabled={busy} className="grid min-w-0 gap-5">
        <IdentityFields draft={draft} update={update} errors={errors} />
        <AboutFields draft={draft} update={update} errors={errors} />
        <Problem of={errors.form} />
        <div className={hub.actions}>
          <button type="submit" className={hub.primaryBtn} disabled={!changed}>
            {busy ? (es ? "Guardando..." : "Saving...") : es ? "Guardar" : "Save"}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
