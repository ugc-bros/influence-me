"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { Loading } from "@/app/onboarding/CreatorParts";
import { loadBrands, type Loaded } from "@/components/BrandPage";
import { callApi } from "@/lib/api-client";
import {
  formOf,
  logoProblemOf,
  logoRefusalOf,
  refusalOf,
  settingsBodyOf,
  settingsErrorsOf,
  type Brand,
  type BrandForm,
  type FormErrors,
} from "@/lib/brand-form";
import type { Text } from "@/lib/creator-onboarding";
import { DeliverableError, uploadFile } from "@/lib/deliverable-client";
import { useLocale } from "@/lib/i18n";
import type { Account } from "@/lib/use-account";
import { logoTypes } from "@/lib/upload-input";
import hub from "./hub.module.css";
import styles from "./settings.module.css";

type Mine = Loaded<{ brands: Brand[]; isCreator: boolean }>;
/** The key of the logo and the signed URL of the last answer that changed it. */
type Logo = { key: string | null; url: string | null };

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

/** The signed URL of a brand's logo, or null when it cannot be read. */
async function loadLogoUrl(brandId: string): Promise<string | null> {
  const result = await callApi<{ logo_url?: string | null }>(`/api/v1/brands/${brandId}`).catch(() => null);
  return result?.data?.logo_url ?? null;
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

  // The list of brands has the key of the logo, not its URL: that one is signed for two minutes,
  // so it is read on each visit and kept here only from the answer that just changed the logo.
  const [logo, setLogo] = useState<Logo>(() => ({ key: brand.logo_file_key ?? null, url: null }));
  const [logoAction, setLogoAction] = useState<"upload" | "remove" | null>(null);
  const [logoProblem, setLogoProblem] = useState<Text | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadButton = useRef<HTMLButtonElement>(null);
  const logoQuery = useQuery({
    queryKey: ["brand-logo", brand.id, logo.key],
    queryFn: () => loadLogoUrl(brand.id),
    enabled: logo.key !== null && logo.url === null,
    staleTime: Infinity,
    gcTime: 0,
  });
  const logoUrl = logo.url ?? logoQuery.data ?? null;
  const showLogo = logoUrl !== null && failedUrl !== logoUrl;
  // A logo action and the Save of the form wait for each other: one write at a time.
  const blocked = busy || logoAction !== null;

  useEffect(() => {
    if (attempts) element.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [attempts]);

  function refuse(found: FormErrors) {
    setErrors(found);
    setAttempts(attempts + 1);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (blocked || !canEdit || !changed) return;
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

  /** Saves the key of the logo and keeps the URL of the answer, which is signed and fresh. */
  async function saveLogo(logo_file_key: string) {
    const result = await callApi<Omit<Brand, "role">>(`/api/v1/brands/${brand.id}`, { logo_file_key }, "PATCH")
      .catch(() => ({ data: undefined, code: "internal" }));
    if (!result.data) {
      setLogoProblem(logoRefusalOf(result.code));
      return false;
    }
    setLogo({ key: logo_file_key || null, url: logo_file_key ? result.data.logo_url ?? null : null });
    onSaved({ ...result.data, role: brand.role });
    return true;
  }

  async function uploadLogo(file: File) {
    setLogoProblem(null);
    setLogoAction("upload");
    try {
      const file_key = await uploadFile({ purpose: "logo", brand_id: brand.id }, file);
      if (await saveLogo(file_key)) toast.success(es ? "Logo guardado" : "Logo saved");
    } catch (error) {
      setLogoProblem(logoRefusalOf(error instanceof DeliverableError ? error.code : "upload_failed"));
    } finally {
      setLogoAction(null);
    }
  }

  async function removeLogo() {
    if (blocked) return;
    setLogoProblem(null);
    setLogoAction("remove");
    try {
      if (!(await saveLogo(""))) return;
      toast.success(es ? "Logo eliminado" : "Logo removed");
      // The Remove button goes away: focus lands on the button that is still there.
      uploadButton.current?.focus();
    } finally {
      setLogoAction(null);
    }
  }

  async function choseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Emptied so that choosing the same file again, after an error, fires change once more.
    event.target.value = "";
    if (!file || blocked) return;
    const invalid = logoProblemOf(file);
    if (invalid) {
      setLogoProblem(invalid);
      return;
    }
    await uploadLogo(file);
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
  const logoHint = `${id}-logo-hint`;
  const logoAlert = `${id}-logo-alert`;

  return (
    <form ref={element} onSubmit={submit} noValidate className={styles.form}>
      <div className={styles.logo}>
        <span className={styles.logoBox}>
          {showLogo ? (
            <Image
              src={logoUrl}
              alt={es ? `Logo de ${brand.name}` : `${brand.name} logo`}
              width={72}
              height={72}
              unoptimized
              className={styles.logoImg}
              onError={() => setFailedUrl(logoUrl)}
            />
          ) : (
            <span className={styles.logoInitial} aria-hidden="true">{brand.name.trim().slice(0, 1).toUpperCase()}</span>
          )}
        </span>
        {canEdit && (
          <div className={styles.logoBody}>
            {/* aria-disabled instead of disabled: a disabled button loses the focus it has. */}
            <div className={styles.logoActions}>
              <button
                ref={uploadButton}
                type="button"
                className={hub.ghostBtn}
                aria-disabled={blocked}
                aria-describedby={logoProblem ? `${logoHint} ${logoAlert}` : logoHint}
                onClick={() => { if (!blocked) fileInput.current?.click(); }}
              >
                <UploadCloud size={15} aria-hidden="true" />
                <span>
                  {logo.key
                    ? es ? "Cambiar logo" : "Change logo"
                    : es ? "Subir logo" : "Upload logo"}
                </span>
              </button>
              {logo.key && (
                <button
                  type="button"
                  className={hub.quietBtn}
                  aria-disabled={blocked}
                  aria-describedby={logoProblem ? logoAlert : undefined}
                  onClick={removeLogo}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>{es ? "Quitar logo" : "Remove logo"}</span>
                </button>
              )}
              <input
                ref={fileInput}
                type="file"
                accept={logoTypes.join(",")}
                hidden
                onChange={choseFile}
              />
            </div>
            <p id={logoHint} className={hub.hint}>
              {es ? "PNG, JPEG o WebP · hasta 5 MiB" : "PNG, JPEG or WebP · up to 5 MiB"}
            </p>
            {/* Always there: a live region only announces what changes inside it. */}
            <p role="status" className={hub.hint}>
              {logoAction === "upload" && (es ? "Subiendo el logo..." : "Uploading the logo...")}
              {logoAction === "remove" && (es ? "Quitando el logo..." : "Removing the logo...")}
            </p>
            {logoProblem && (
              <p id={logoAlert} role="alert" className="text-sm text-error">{logoProblem[lang]}</p>
            )}
          </div>
        )}
      </div>
      <fieldset disabled={blocked} className={`${styles.form} min-w-0`}>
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
