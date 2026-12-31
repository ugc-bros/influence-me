"use client";

import { useId, useRef, useState, type FormEvent, type RefObject } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Check,
  Pencil,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { languages as languageNames } from "@/app/onboarding/creator-options";
import { callApi } from "@/lib/api-client";
import { useLocale } from "@/lib/i18n";
import type { Account } from "@/lib/use-account";
import { PageHeader } from "./brand/bits";
import { VideoViewer } from "./VideoViewer";
import hub from "./brand/hub.module.css";
import styles from "./CreatorPortfolioLive.module.css";

const path = "/api/v1/me/portfolio-videos";
const maxVideos = 24;
const maxVideoBytes = 100 * 1024 * 1024;
const uploadTypes = ["video/mp4", "video/quicktime", "video/x-m4v", "video/webm"];

type CatalogItem = { id: string; key: string; name: string };
type Video = {
  id: string;
  brand_name: string;
  product_name: string;
  format_id: string;
  sector_id: string;
  language: string;
  video_asset_id: string | null;
  source_url: string | null;
  verification: "verified" | "declared";
  is_featured: boolean;
  position: number;
  contract_id: string | null;
  created_at: string;
  updated_at: string;
};
type Loaded = {
  videos: Video[];
  formats: CatalogItem[];
  sectors: CatalogItem[];
  username: string | null;
  status: string | null;
};
type Result = { data?: Loaded; code?: string };

type Draft = {
  brand_name: string;
  product_name: string;
  format_id: string;
  sector_id: string;
  language: string;
  source_url: string;
  file: File | null;
};

async function request<T>(url: string, body?: object, method?: string): Promise<{ data?: T; code?: string }> {
  try {
    return await callApi<T>(url, body, method);
  } catch {
    return { code: "internal" };
  }
}

async function load(): Promise<Result> {
  const [videos, formats, sectors, profile] = await Promise.all([
    request<{ portfolio_videos: Video[] }>(path),
    request<{ formats: CatalogItem[] }>("/api/v1/formats"),
    request<{ sectors: CatalogItem[] }>("/api/v1/sectors"),
    request<{ username: string; status: string }>("/api/v1/me/creator"),
  ]);
  if (!videos.data) return { code: videos.code };
  if (!formats.data || !sectors.data) return { code: formats.code ?? sectors.code ?? "internal" };
  return {
    data: {
      videos: videos.data.portfolio_videos,
      formats: formats.data.formats,
      sectors: sectors.data.sectors,
      username: profile.data?.username ?? null,
      status: profile.data?.status ?? null,
    },
  };
}

function problemText(code: string, es: boolean) {
  const texts: Record<string, [string, string]> = {
    not_creator: ["Create your creator profile first.", "Primero crea tu perfil de creadora."],
    terms_pending: ["Accept the terms to continue.", "Acepta los términos para continuar."],
    unauthenticated: ["Sign in again to continue.", "Inicia sesión de nuevo para continuar."],
    portfolio_video_limit_reached: ["Your portfolio already has 24 videos.", "Tu portafolio ya tiene 24 videos."],
    invalid_position: ["The position must be between 1 and 1000.", "La posición debe estar entre 1 y 1000."],
    invalid_brand_name: ["Write the brand of the video (up to 80 characters).", "Escribe la marca del video (hasta 80 caracteres)."],
    invalid_product_name: ["Write the product of the video (up to 100 characters).", "Escribe el producto del video (hasta 100 caracteres)."],
    invalid_format_id: ["Choose a format from the list.", "Elige un formato de la lista."],
    invalid_sector_id: ["Choose a sector from the list.", "Elige un sector de la lista."],
    invalid_language: ["Choose a language from the list.", "Elige un idioma de la lista."],
    invalid_source_url: ["Write a link that starts with https:// (up to 500 characters).", "Escribe un enlace que empiece con https:// (hasta 500 caracteres)."],
    invalid_video_asset_id: ["Upload a video or add a link.", "Sube un video o agrega un enlace."],
    invalid_content_type: ["Choose an MP4, MOV, M4V or WebM video.", "Elige un video MP4, MOV, M4V o WebM."],
    invalid_size: ["The video must weigh between 1 byte and 100 MiB.", "El video debe pesar entre 1 byte y 100 MiB."],
    invalid_file: ["The file did not match what was announced. Try again.", "El archivo no coincidió con lo anunciado. Intenta de nuevo."],
    invalid_checksum: ["The file could not be verified. Try again.", "No se pudo verificar el archivo. Intenta de nuevo."],
    upload_failed: ["The upload failed. Try again.", "No se pudo subir el archivo. Intenta de nuevo."],
    upload_not_found: ["The upload expired. Try again.", "La subida expiró. Intenta de nuevo."],
    invalid_body: ["Check the data and try again.", "Revisa los datos e intenta de nuevo."],
  };
  const text = texts[code];
  return text ? text[es ? 1 : 0] : es ? "Algo falló de nuestro lado. Intenta de nuevo." : "Something went wrong. Please try again.";
}

async function uploadPortfolioVideo(file: File): Promise<{ key: string } | { code: string }> {
  if (!uploadTypes.includes(file.type)) return { code: "invalid_content_type" };
  if (!file.size || file.size > maxVideoBytes) return { code: "invalid_size" };
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  const checksum = btoa(String.fromCharCode(...new Uint8Array(digest)));
  const body = { purpose: "portfolio_video", content_type: file.type, size: file.size, checksum };
  const started = await request<{ upload_id: string; upload_url: string }>("/api/v1/uploads", body);
  if (!started.data) return { code: started.code ?? "upload_failed" };
  let uploaded = false;
  try {
    const response = await fetch(started.data.upload_url, {
      method: "PUT",
      headers: { "Content-Type": file.type, "If-None-Match": "*" },
      body: file,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
    });
    uploaded = response.ok;
  } catch {
    uploaded = false;
  }
  if (!uploaded) return { code: "upload_failed" };
  const completed = await request<{ file_key: string }>(`/api/v1/uploads/${started.data.upload_id}/complete`, body);
  if (!completed.data) return { code: completed.code ?? "upload_failed" };
  return { key: completed.data.file_key };
}

function languageOptions(es: boolean) {
  return Object.entries(languageNames).map(([code, names]) => ({ value: code, label: names[es ? 1 : 0] }));
}

function VideoFields({
  idPrefix,
  draft,
  update,
  formats,
  sectors,
  es,
  includeFile,
  fileRef,
}: {
  idPrefix: string;
  draft: Draft;
  update: (changes: Partial<Draft>) => void;
  formats: CatalogItem[];
  sectors: CatalogItem[];
  es: boolean;
  includeFile: boolean;
  fileRef?: RefObject<HTMLInputElement | null>;
}) {
  return (
    <div className={styles.fieldsGrid}>
      <label className={hub.field} htmlFor={`${idPrefix}-brand`}>
        <span>{es ? "Marca" : "Brand"}</span>
        <input id={`${idPrefix}-brand`} value={draft.brand_name}
          onChange={(e) => update({ brand_name: e.target.value })} maxLength={80} required />
      </label>
      <label className={hub.field} htmlFor={`${idPrefix}-product`}>
        <span>{es ? "Producto" : "Product"}</span>
        <input id={`${idPrefix}-product`} value={draft.product_name}
          onChange={(e) => update({ product_name: e.target.value })} maxLength={100} required />
      </label>
      <label className={hub.field} htmlFor={`${idPrefix}-format`}>
        <span>{es ? "Formato" : "Format"}</span>
        <select id={`${idPrefix}-format`} value={draft.format_id}
          onChange={(e) => update({ format_id: e.target.value })} required>
          <option value="" disabled>{es ? "Elige un formato" : "Choose a format"}</option>
          {formats.map((format) => <option key={format.id} value={format.id}>{format.name}</option>)}
        </select>
      </label>
      <label className={hub.field} htmlFor={`${idPrefix}-sector`}>
        <span>{es ? "Sector" : "Sector"}</span>
        <select id={`${idPrefix}-sector`} value={draft.sector_id}
          onChange={(e) => update({ sector_id: e.target.value })} required>
          <option value="" disabled>{es ? "Elige un sector" : "Choose a sector"}</option>
          {sectors.map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}
        </select>
      </label>
      <label className={hub.field} htmlFor={`${idPrefix}-language`}>
        <span>{es ? "Idioma" : "Language"}</span>
        <select id={`${idPrefix}-language`} value={draft.language}
          onChange={(e) => update({ language: e.target.value })} required>
          {languageOptions(es).map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </label>
      <label className={hub.field} htmlFor={`${idPrefix}-url`}>
        <span>{es ? "Enlace del video (opcional)" : "Video link (optional)"}</span>
        <input id={`${idPrefix}-url`} type="url" value={draft.source_url}
          placeholder="https://..." onChange={(e) => update({ source_url: e.target.value })} maxLength={500} />
      </label>
      {includeFile && (
        <label className={hub.field} htmlFor={`${idPrefix}-file`}>
          <span>{es ? "Archivo del video" : "Video file"}</span>
          <input ref={fileRef} id={`${idPrefix}-file`} type="file"
            accept="video/mp4,video/quicktime,video/x-m4v,video/webm"
            onChange={(e) => update({ file: e.target.files?.[0] ?? null })} />
          <span className={hub.hint}>
            {es ? "MP4, MOV, M4V o WebM · hasta 100 MiB" : "MP4, MOV, M4V or WebM · up to 100 MiB"}
          </span>
        </label>
      )}
    </div>
  );
}

function AddVideoForm({
  videosCount,
  formats,
  sectors,
  es,
  onSaved,
}: {
  videosCount: number;
  formats: CatalogItem[];
  sectors: CatalogItem[];
  es: boolean;
  onSaved: () => Promise<void>;
}) {
  const idPrefix = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Draft>({
    brand_name: "", product_name: "", format_id: formats[0]?.id ?? "", sector_id: sectors[0]?.id ?? "",
    language: "es", source_url: "", file: null,
  });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const reachedLimit = videosCount >= maxVideos;

  function update(changes: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...changes }));
    if (problem) setProblem(undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || reachedLimit) return;
    setBusy(true);
    setProblem(undefined);
    let videoAssetId: string | null = null;
    if (draft.file) {
      const uploaded = await uploadPortfolioVideo(draft.file);
      if (!("key" in uploaded)) {
        setBusy(false);
        setProblem(problemText(uploaded.code, es));
        return;
      }
      videoAssetId = uploaded.key;
    }
    const sourceUrl = draft.source_url.trim();
    if (!videoAssetId && !sourceUrl) {
      setBusy(false);
      setProblem(problemText("invalid_video_asset_id", es));
      return;
    }
    const body: Record<string, string> = {
      brand_name: draft.brand_name.trim(), product_name: draft.product_name.trim(),
      format_id: draft.format_id, sector_id: draft.sector_id, language: draft.language,
    };
    if (sourceUrl) body.source_url = sourceUrl;
    if (videoAssetId) body.video_asset_id = videoAssetId;
    const result = await request<Video>(path, body, "POST");
    setBusy(false);
    if (!result.data) {
      const code = result.code ?? "internal";
      setProblem(problemText(code, es));
      return;
    }
    setDraft({ brand_name: "", product_name: "", format_id: formats[0]?.id ?? "", sector_id: sectors[0]?.id ?? "",
      language: "es", source_url: "", file: null });
    if (fileRef.current) fileRef.current.value = "";
    toast.success(es ? "Video agregado a tu portafolio" : "Video added to your portfolio");
    await onSaved();
  }

  return (
    <section className={hub.card} aria-labelledby={`${idPrefix}-add-title`}>
      <div className={hub.cardHead}>
        <div>
          <span className={hub.overline}>{es ? "Nuevo video" : "New video"}</span>
          <h2 id={`${idPrefix}-add-title`}>{es ? "Agrega un video a tu Media Kit" : "Add a video to your Media Kit"}</h2>
        </div>
        <span className={hub.hint}>{videosCount}/{maxVideos}</span>
      </div>
      <p className={hub.muted}>
        {es ? "Sube un archivo o comparte un enlace. Los videos declarados se muestran con su etiqueta."
          : "Upload a file or share a link. Declared videos appear with their label."}
      </p>
      {reachedLimit ? (
        <p role="status" className={hub.muted}>
          {es ? "Llegaste al límite de 24 videos. Borra uno para agregar otro." : "You reached the 24-video limit. Delete one to add another."}
        </p>
      ) : (
        <form onSubmit={submit}>
          <fieldset disabled={busy} className={styles.formBody}>
            <VideoFields idPrefix={idPrefix} draft={draft} update={update} formats={formats} sectors={sectors}
              es={es} includeFile fileRef={fileRef} />
            {problem && <p role="alert" className="text-sm text-error">{problem}</p>}
            <div className={hub.actions}>
              <button type="submit" className={hub.primaryBtn} disabled={busy}>
                {busy ? <UploadCloud size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
                <span>{busy ? (es ? "Guardando..." : "Saving...") : es ? "Agregar video" : "Add video"}</span>
              </button>
            </div>
          </fieldset>
        </form>
      )}
    </section>
  );
}

function VideoCard({
  video,
  formats,
  sectors,
  es,
  onChanged,
}: {
  video: Video;
  formats: CatalogItem[];
  sectors: CatalogItem[];
  es: boolean;
  onChanged: () => Promise<void>;
}) {
  const idPrefix = useId();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>({
    brand_name: video.brand_name, product_name: video.product_name, format_id: video.format_id,
    sector_id: video.sector_id, language: video.language, source_url: video.source_url ?? "", file: null,
  });
  const [position, setPosition] = useState(String(video.position));
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState<string>();
  const formatName = formats.find((format) => format.id === video.format_id)?.name ?? "";
  const sectorName = sectors.find((sector) => sector.id === video.sector_id)?.name ?? "";
  const languageName = languageNames[video.language]?.[es ? 1 : 0] ?? video.language;

  function update(changes: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...changes }));
    if (problem) setProblem(undefined);
  }

  async function toggleFeatured() {
    if (busy) return;
    setBusy(true);
    const result = await request<Video>(`${path}/${video.id}`, { is_featured: !video.is_featured }, "PATCH");
    setBusy(false);
    if (!result.data) {
      setProblem(problemText(result.code ?? "internal", es));
      return;
    }
    await onChanged();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const parsedPosition = Number(position);
    if (!Number.isInteger(parsedPosition) || parsedPosition < 1 || parsedPosition > 1000) {
      setProblem(problemText("invalid_position", es));
      return;
    }
    setBusy(true);
    setProblem(undefined);
    const body: Record<string, string | number | boolean> = {
      brand_name: draft.brand_name.trim(), product_name: draft.product_name.trim(), format_id: draft.format_id,
      sector_id: draft.sector_id, language: draft.language, source_url: draft.source_url.trim(), position: parsedPosition,
    };
    const result = await request<Video>(`${path}/${video.id}`, body, "PATCH");
    setBusy(false);
    if (!result.data) {
      setProblem(problemText(result.code ?? "internal", es));
      return;
    }
    setEditing(false);
    toast.success(es ? "Video actualizado" : "Video updated");
    await onChanged();
  }

  async function remove() {
    if (busy) return;
    setBusy(true);
    setProblem(undefined);
    const result = await request<null>(`${path}/${video.id}`, undefined, "DELETE");
    setBusy(false);
    if (result.code) {
      setProblem(problemText(result.code, es));
      setConfirming(false);
      return;
    }
    setConfirming(false);
    toast.success(es ? "Video eliminado" : "Video deleted");
    await onChanged();
  }

  return (
    <article className={styles.videoCard} aria-labelledby={`${idPrefix}-title`}>
      <div className={styles.videoHead}>
        <div className={styles.videoTitle}>
          <span className={hub.overline}>{es ? "Posición" : "Position"} {video.position}</span>
          <h3 id={`${idPrefix}-title`}>{video.brand_name} · {video.product_name}</h3>
          <p>{[formatName, sectorName, languageName].filter(Boolean).join(" · ")}</p>
        </div>
        <div className={styles.badges}>
          <span className={`${hub.chip} ${video.verification === "verified" ? hub.chip_approved : hub.chip_review}`}>
            {video.verification === "verified" ? (es ? "Verificado" : "Verified") : (es ? "Declarado" : "Declared")}
          </span>
          {video.is_featured && (
            <span className={`${hub.chip} ${hub.chip_published}`}>
              <Star size={11} aria-hidden="true" /> {es ? "Destacado" : "Featured"}
            </span>
          )}
        </div>
      </div>

      {!editing && (
        <div className={styles.videoMeta}>
          {video.video_asset_id && (
            <span className={styles.metaPill}><Check size={12} aria-hidden="true" /> {es ? "Archivo subido" : "Uploaded file"}</span>
          )}
          {video.source_url && (
            <a href={video.source_url} target="_blank" rel="noreferrer" className={hub.textLink}>
              {video.source_url} <ArrowUpRight size={12} aria-hidden="true" />
            </a>
          )}
        </div>
      )}

      {!editing && video.video_asset_id && (
        <VideoViewer path={`${path}/${video.id}/video`} label={`${video.brand_name} · ${video.product_name}`} es={es} />
      )}

      {editing && (
        <form onSubmit={save} className={styles.editForm}>
          <fieldset disabled={busy} className={styles.formBody}>
            <VideoFields idPrefix={idPrefix} draft={draft} update={update} formats={formats} sectors={sectors}
              es={es} includeFile={false} />
            <label className={hub.field} htmlFor={`${idPrefix}-position`}>
              <span>{es ? "Posición (1 a 1000)" : "Position (1 to 1000)"}</span>
              <input id={`${idPrefix}-position`} type="number" min={1} max={1000} value={position}
                onChange={(e) => setPosition(e.target.value)} required />
            </label>
            <div className={hub.actions}>
              <button type="button" className={hub.quietBtn} disabled={busy} onClick={() => { setEditing(false); setProblem(undefined); }}>
                <X size={14} aria-hidden="true" /> <span>{es ? "Cancelar" : "Cancel"}</span>
              </button>
              <button type="submit" className={hub.primaryBtn} disabled={busy}>
                <Check size={14} aria-hidden="true" /> <span>{busy ? (es ? "Guardando..." : "Saving...") : es ? "Guardar" : "Save"}</span>
              </button>
            </div>
          </fieldset>
        </form>
      )}

      {problem && <p role="alert" className="text-sm text-error">{problem}</p>}

      {!editing && (
        <div className={styles.cardActions}>
          <button type="button" className={hub.quietBtn} disabled={busy} onClick={toggleFeatured}>
            <Star size={14} aria-hidden="true" />
            <span>{video.is_featured ? (es ? "Quitar destacado" : "Unfeature") : (es ? "Destacar" : "Feature")}</span>
          </button>
          <button type="button" className={hub.quietBtn} disabled={busy}
            onClick={() => { setEditing(true); setPosition(String(video.position)); }}>
            <Pencil size={14} aria-hidden="true" /> <span>{es ? "Editar" : "Edit"}</span>
          </button>
          {confirming ? (
            <span className={styles.confirm} role="group" aria-label={es ? "Confirmar borrado" : "Confirm deletion"}>
              <span>{es ? "¿Borrar este video?" : "Delete this video?"}</span>
              <button type="button" className={styles.dangerBtn} disabled={busy} onClick={remove}>
                {busy ? (es ? "Borrando..." : "Deleting...") : es ? "Sí, borrar" : "Yes, delete"}
              </button>
              <button type="button" className={hub.quietBtn} disabled={busy} onClick={() => setConfirming(false)}>
                {es ? "Cancelar" : "Cancel"}
              </button>
            </span>
          ) : (
            <button type="button" className={styles.dangerBtn} disabled={busy} onClick={() => setConfirming(true)}>
              <Trash2 size={14} aria-hidden="true" /> <span>{es ? "Borrar" : "Delete"}</span>
            </button>
          )}
        </div>
      )}
    </article>
  );
}

export function CreatorPortfolioLive({ account }: { account: Extract<Account, { kind: "signed-in" }> }) {
  const es = useLocale()[0] === "es";
  const queryClient = useQueryClient();
  const queryKey = ["portfolio-videos", account.id];
  const { data, isFetching, refetch } = useQuery({
    queryKey,
    queryFn: () => load().catch((): Result => ({ code: "internal" })),
    staleTime: 0,
    gcTime: 0,
  });
  const loaded = data?.data;
  const code = isFetching ? undefined : data?.code;
  const refresh = async () => { await queryClient.invalidateQueries({ queryKey }); };

  if (!loaded && !code) {
    return <p role="status" className="px-4 py-14 text-center text-sm text-ink-muted">{es ? "Cargando tu portafolio..." : "Loading your portfolio..."}</p>;
  }
  if (!loaded && code === "not_creator") {
    return (
      <div className={hub.page}>
        <PageHeader title="Media Kit" />
        <div className={hub.empty}>
          <strong>{es ? "Primero crea tu perfil de creadora" : "Create your creator profile first"}</strong>
          <p>{es ? "Cuando tengas perfil podrás subir y ordenar tus videos." : "Once you have a profile you can upload and order your videos."}</p>
          <Link href="/onboarding?role=creator" className={hub.primaryBtn}>{es ? "Crear perfil" : "Create profile"}</Link>
        </div>
      </div>
    );
  }
  if (!loaded) {
    return (
      <div className={hub.page}>
        <PageHeader title="Media Kit" />
        <div className={hub.empty}>
          <strong>{es ? "No pudimos cargar tu portafolio" : "We could not load your portfolio"}</strong>
          <p>{problemText(code ?? "internal", es)}</p>
          <button type="button" className={hub.primaryBtn} onClick={() => refetch()}>
            {es ? "Intentar de nuevo" : "Try again"}
          </button>
        </div>
      </div>
    );
  }

  const publicLink = loaded.username && loaded.status === "active" ? `/creator/${loaded.username}` : null;
  return (
    <div className={hub.page}>
      <PageHeader
        title="Media Kit"
        meta={[
          `${loaded.videos.length}/${maxVideos} ${es ? "videos" : "videos"}`,
          publicLink ? `@${loaded.username}` : loaded.username ? (es ? `Perfil ${loaded.status}` : `Profile ${loaded.status}`) : (es ? "Tu portafolio público" : "Your public portfolio"),
        ]}
        actions={[
          ...(publicLink ? [
            <Link key="public" href={publicLink} target="_blank" className={hub.ghostBtn}>
              {es ? "Ver página pública" : "View public page"} <ArrowUpRight size={14} aria-hidden="true" />
            </Link>,
          ] : []),
          <button key="refresh" type="button" className={hub.ghostBtn} disabled={isFetching} onClick={() => refresh()}>
            <RefreshCw size={14} aria-hidden="true" /> <span>{es ? "Actualizar" : "Refresh"}</span>
          </button>,
        ]}
      />

      <section className={hub.card}>
        <div className={hub.cardHead}>
          <div>
            <span className={hub.overline}>{es ? "Portafolio" : "Portfolio"}</span>
            <h2>{es ? "Los videos de tu Media Kit" : "Videos in your Media Kit"}</h2>
          </div>
        </div>
        <p className={hub.muted}>
          {es
            ? "Sube tus mejores videos, ordénalos con la posición y destaca hasta los que quieras. La página pública solo muestra perfiles activos."
            : "Upload your best videos, order them by position and feature the ones you want. The public page only shows active profiles."}
        </p>
      </section>

      <AddVideoForm videosCount={loaded.videos.length} formats={loaded.formats} sectors={loaded.sectors}
        es={es} onSaved={refresh} />

      {loaded.videos.length === 0 ? (
        <div className={hub.empty} role="status">
          <strong>{es ? "Todavía no tienes videos" : "You do not have videos yet"}</strong>
          <p>{es ? "Agrega tu primer video con un archivo o un enlace de tu portafolio." : "Add your first video with a file or a link from your portfolio."}</p>
        </div>
      ) : (
        <div className={styles.videoList}>
          {loaded.videos.map((video) => (
            <VideoCard key={video.id} video={video} formats={loaded.formats} sectors={loaded.sectors}
              es={es} onChanged={refresh} />
          ))}
        </div>
      )}
    </div>
  );
}
