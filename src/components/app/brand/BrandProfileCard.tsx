"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loading } from "@/app/onboarding/CreatorParts";
import { loadBrands, type Loaded } from "@/components/BrandPage";
import { callApi } from "@/lib/api-client";
import { formOf, refusalOf, settingsBodyOf, settingsErrorsOf, type Brand, type BrandForm, type FormErrors } from "@/lib/brand-form";
import { useLocale } from "@/lib/i18n";
import type { Account } from "@/lib/use-account";
import hub from "./hub.module.css";
import styles from "./settings.module.css";

type Mine = Loaded<{ brands: Brand[]; isCreator: boolean }>;

/** The brand of the account: the one it owns, or else the first it belongs to. */
export function useBrands(account: Account) {
  const queryClient = useQueryClient();
  const userId = account.kind === "signed-in" ? account.id : null;
  const queryKey = ["brands", userId];
  const { data, isFetching, refetch } = useQuery({
    queryKey,
    queryFn: () => loadBrands().catch((): Mine => ({ code: "internal" })),
    enabled: userId !== null,
    // Read again on each visit, but never while someone is writing.
    staleTime: Infinity,
    gcTime: 0,
  });
  const brands = data?.data?.brands;
  return {
    brand: brands?.find(({ role }) => role === "owner") ?? brands?.[0],
    loaded: brands !== undefined,
    code: account.kind === "error" ? "session" : isFetching ? undefined : data?.code,
    // A session that failed is only checked again with the page.
    onRetry: () => { if (userId) refetch(); else window.location.reload(); },
    onSaved: (brand: Brand) => queryClient.setQueryData<Mine>(queryKey, (mine) =>
      mine?.data && { data: { ...mine.data, brands: mine.data.brands.map((item) => (item.id === brand.id ? brand : item)) } }),
  };
}

/** The brand profile of a signed-in account. Unlike the demo's, it is saved in the API. */
export function BrandProfileCard({ brand, loaded, code, onRetry, onSaved }: ReturnType<typeof useBrands>) {
  const es = useLocale()[0] === "es";
  return (
    <section className={hub.card} aria-label={es ? "Perfil de marca" : "Brand profile"}>
      <div className={hub.cardHead}>
        <h2>{es ? "Perfil de marca" : "Brand profile"}</h2>
      </div>
      {brand && <ProfileForm key={brand.id} brand={brand} onSaved={onSaved} />}
      {!brand && loaded && (
        <>
          <p className={hub.muted}>{es ? "Esta cuenta todavía no tiene una marca." : "This account does not have a brand yet."}</p>
          <Link href="/onboarding?role=brand" className={hub.textLink}>{es ? "Crear tu marca" : "Create your brand"}</Link>
        </>
      )}
      {!loaded && <Loading code={code} what={["your brand", "tu marca"]} onRetry={onRetry} />}
    </section>
  );
}

function ProfileForm({ brand, onSaved }: { brand: Brand; onSaved: (brand: Brand) => void }) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const id = useId();
  const [form, setForm] = useState(() => formOf(brand));
  const [errors, setErrors] = useState<FormErrors>({});
  const [attempts, setAttempts] = useState(0);
  const [busy, setBusy] = useState(false);
  const element = useRef<HTMLFormElement>(null);
  // The API decides who can change a brand. This only avoids a form that would be refused.
  const canEdit = brand.role === "owner";
  const changed = JSON.stringify(form) !== JSON.stringify(formOf(brand));

  useEffect(() => {
    if (attempts) element.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [attempts]);

  function refuse(found: FormErrors) {
    setErrors(found);
    setAttempts(attempts + 1);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !canEdit || !changed) return;
    const invalid = settingsErrorsOf(form);
    if (Object.keys(invalid).length) return refuse(invalid);

    setBusy(true);
    const result = await callApi<Omit<Brand, "role">>(`/api/v1/brands/${brand.id}`, settingsBodyOf(form), "PATCH")
      .catch(() => ({ data: undefined, code: "internal" }));
    setBusy(false);
    if (!result.data) return refuse(refusalOf(result.code));

    const saved = { ...result.data, role: brand.role };
    setErrors({});
    setForm(formOf(saved));
    onSaved(saved);
    toast.success(es ? "Perfil guardado" : "Profile saved");
  }

  const field = (name: keyof BrandForm) => ({
    value: form[name],
    readOnly: !canEdit,
    "aria-invalid": Boolean(errors[name]),
    "aria-describedby": errors[name] && `${id}-${name}`,
    onChange: ({ target }: { target: { value: string } }) => {
      setForm({ ...form, [name]: target.value });
      setErrors({ ...errors, [name]: undefined, form: undefined });
    },
  });
  const problem = (name: keyof FormErrors) => errors[name] && (
    <p id={`${id}-${name}`} role="alert" className="text-sm text-error">{errors[name][lang]}</p>
  );

  return (
    <form ref={element} onSubmit={submit} noValidate>
      <fieldset disabled={busy} className={`${styles.form} min-w-0`}>
        <label className={hub.field}>
          <span>{es ? "Nombre" : "Name"}</span>
          <input autoComplete="organization" aria-required {...field("name")} />
        </label>
        {problem("name")}
        <label className={hub.field}>
          <span>{es ? "Sitio web" : "Website"}</span>
          <input type="url" inputMode="url" autoComplete="url" {...field("website_url")} />
        </label>
        {problem("website_url")}
        <label className={hub.field}>
          <span>{es ? "Qué vendes" : "What you sell"}</span>
          <textarea rows={3} {...field("description")} />
          <span className={hub.hint}>{es ? "La IA lo usa para escribir cada brief." : "AI uses it to write every brief."}</span>
        </label>
        {problem("description")}
        {problem("form")}
        {canEdit ? (
          <div className={hub.actions}>
            <button type="submit" className={hub.primaryBtn} disabled={!changed}>
              {busy ? (es ? "Guardando..." : "Saving...") : es ? "Guardar" : "Save"}
            </button>
          </div>
        ) : (
          <p className={hub.hint}>{es ? "Solo quien es dueño de la marca puede cambiar estos datos." : "Only the owner of the brand can change these details."}</p>
        )}
      </fieldset>
    </form>
  );
}
