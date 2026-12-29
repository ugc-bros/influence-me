"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clapperboard,
  LayoutGrid,
  Minus,
  Plus,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { OnsetLogo } from "@/components/ui";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import { getAmplifyBrowserClient } from "@/lib/amplify-client";
import { formatUsd, weeklyCost } from "@/lib/brand-demo";
import { makeCampaign, saveCampaign } from "@/lib/campaigns";
import { TIER_SPECS, type CampaignFormat, type CreatorTier, type GeneratedBrief } from "@/lib/domain";
import { useLocale } from "@/lib/i18n";
import { campaignWorkspace, useAccount } from "@/lib/use-account";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  subscribeWorkspaceProfile,
  type CreatorSocialId,
} from "@/lib/workspace-preview";
import { useBrands } from "./BrandProfileCard";
import hub from "./hub.module.css";
import styles from "./builder.module.css";

type Step = 0 | 1 | 2;
const PLATFORMS: CreatorSocialId[] = ["tiktok", "instagram", "youtube"];
const PLATFORM_LABEL = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube", facebook: "Facebook" };
const TIERS: CreatorTier[] = ["bronze", "silver", "gold"];

// Three steps, one decision each: what to promote, the AI brief, then who,
// where, how many and how much. Prefilled from the brand.
export function CampaignBuilder() {
  const [locale] = useLocale();
  const es = locale === "es";
  const router = useRouter();
  const account = useAccount();
  const sample = useSyncExternalStore(subscribeWorkspaceProfile, readWorkspaceProfile, () => DEFAULT_WORKSPACE_PROFILE);
  const { brand } = useBrands(account);
  // The profile saved in this browser is only for the demo. A real account has its own brand.
  const profile = account.kind === "demo" || account.kind === "signed-out"
    ? sample
    : { brandName: brand?.name ?? "", brandWebsite: brand?.website_url ?? "", goal: "paid_ads", plannedCreators: 1 };

  const [step, setStep] = useState<Step>(0);
  const [url, setUrl] = useState<string | null>(null);
  const [format, setFormat] = useState<CampaignFormat | null>(null);
  const [brief, setBrief] = useState<GeneratedBrief | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tier, setTier] = useState<CreatorTier>("silver");
  const [platforms, setPlatforms] = useState<CreatorSocialId[]>(["tiktok", "instagram"]);
  const [videos, setVideos] = useState(4);
  const [creators, setCreators] = useState<number | null>(null);
  const [launching, setLaunching] = useState(false);

  // Until the brand edits them, the fields follow its profile.
  const productUrl = url ?? profile.brandWebsite;
  const chosenFormat: CampaignFormat = format ?? (profile.goal === "organic_canvas" ? "canvas" : "classic_ugc");
  const creatorCount = creators ?? Math.min(4, Math.max(1, profile.plannedCreators));
  const spec = TIER_SPECS[tier];
  const pay =
    chosenFormat === "canvas"
      ? Math.round((spec.canvasBaseUsd / 4) * creatorCount * 100) / 100
      : spec.ugcStandardUsd * videos;
  const cost = weeklyCost(pay);
  const goal =
    chosenFormat === "canvas"
      ? `Daily organic posts on ${platforms.join(", ")}`
      : `${videos} UGC videos a week for ${platforms.join(", ")}`;

  async function requestBrief() {
    const session = account.kind === "signed-in" ? await getAmplifyBrowserClient()?.auth.getSession() : null;
    const token = session?.data.session?.access_token;
    const res = await fetch("/api/ai/brief", {
      method: "POST",
      headers: { "content-type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
      body: JSON.stringify({
        productUrl,
        brandName: profile.brandName,
        format: chosenFormat,
        tier,
        goal,
        videoCount: chosenFormat === "canvas" ? 30 : videos,
      }),
    });
    if (!res.ok) throw new Error("brief");
    return (await res.json()) as GeneratedBrief;
  }

  async function draft() {
    setDrafting(true);
    setError(null);
    try {
      setBrief(await requestBrief());
      setStep(1);
    } catch {
      setError(es ? "No se pudo escribir el brief. Intenta otra vez." : "Couldn't write the brief. Try again.");
    } finally {
      setDrafting(false);
    }
  }

  async function launch() {
    if (!brief || launching || account.kind === "loading") return;
    if (account.kind === "signed-out") {
      setError(es ? "Inicia sesión para lanzar la campaña." : "Sign in to launch the campaign.");
      return;
    }
    if (account.kind === "error") {
      setError(es ? "No pudimos revisar tu sesión. Recarga la página." : "We couldn't check your session. Reload the page.");
      return;
    }
    setLaunching(true);
    setError(null);
    try {
      const campaign = makeCampaign(
        {
          ...brief,
          format: chosenFormat,
          recommendedTier: tier,
          hooks: brief.hooks.filter((h) => h.script.trim()),
        },
        {
          productUrl,
          goal,
          videoCount: chosenFormat === "canvas" ? 30 : videos,
          weeklyPayoutCents: Math.max(1, Math.round(pay * 100)),
        },
      );
      await saveCampaign(campaignWorkspace(account), campaign);
      router.push(`/app/brand/campaigns/${campaign.id}`);
    } catch {
      setError(es ? "No se pudo guardar la campaña. Intenta otra vez." : "Couldn't save the campaign. Try again.");
      setLaunching(false);
    }
  }

  const steps = es
    ? ["Qué promocionas", "Brief con IA", "Ajusta y lanza"]
    : ["What you promote", "AI brief", "Adjust and launch"];

  return (
    <div className={styles.shell}>
      <header className={styles.top}>
        <Link href="/app/brand" aria-label="Onset">
          <OnsetLogo size="sm" />
        </Link>
        <ol className={styles.stepper}>
          {steps.map((label, i) => (
            <li key={label} className={i === step ? styles.stepOn : i < step ? styles.stepDone : ""}>
              <span aria-hidden="true">{i < step ? <Check size={12} strokeWidth={3} /> : i + 1}</span>
              <span className={styles.stepLabel}>{label}</span>
            </li>
          ))}
        </ol>
        <Link href="/app/brand/campaigns" className={hub.iconBtn} aria-label={es ? "Salir" : "Exit"}>
          <X size={16} aria-hidden="true" />
        </Link>
      </header>

      <div className={styles.body}>
        <main className={styles.main}>
          {step === 0 && (
            <section className={styles.section} aria-labelledby="builder-step">
              <h1 id="builder-step">{es ? "¿Qué quieres promocionar?" : "What do you want to promote?"}</h1>
              <p className={styles.lead}>
                {profile.brandName && (es ? `Usamos el perfil de ${profile.brandName}. ` : `We used the ${profile.brandName} profile. `)}
                {es ? "Cambia lo que quieras." : "Change anything you like."}
              </p>
              <label className={hub.field}>
                <span>{es ? "Link del producto" : "Product link"}</span>
                <input
                  value={productUrl}
                  onChange={(event) => setUrl(event.target.value)}
                  inputMode="url"
                  placeholder="https://"
                />
              </label>
              <div className={styles.formats} role="radiogroup" aria-label={es ? "Formato" : "Format"}>
                {(
                  [
                    {
                      id: "classic_ugc" as const,
                      icon: Clapperboard,
                      title: "Classic UGC",
                      text: es ? "Videos para tus anuncios. Pagas por video." : "Videos for your ads. Pay per video.",
                    },
                    {
                      id: "canvas" as const,
                      icon: LayoutGrid,
                      title: "Canvas",
                      text: es
                        ? "El creador publica a diario en sus redes. Pago mensual más bono por vistas."
                        : "The creator posts daily on their channels. Monthly pay plus a views bonus.",
                    },
                  ]
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="radio"
                    aria-checked={chosenFormat === f.id}
                    className={`${styles.format} ${chosenFormat === f.id ? styles.formatOn : ""}`}
                    onClick={() => setFormat(f.id)}
                  >
                    <f.icon size={20} aria-hidden="true" />
                    <strong>{f.title}</strong>
                    <span>{f.text}</span>
                    {chosenFormat === f.id && (
                      <span className={styles.formatCheck} aria-hidden="true">
                        <Check size={12} strokeWidth={3} />
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </section>
          )}

          {step === 1 && brief && (
            <section className={styles.section} aria-labelledby="builder-step">
              <h1 id="builder-step">{es ? "Revisa el brief" : "Check the brief"}</h1>
              <p className={styles.lead}>
                <Sparkles size={14} aria-hidden="true" />{" "}
                {brief.source === "amazon-bedrock"
                  ? es ? "Escrito con Amazon Bedrock. Edita lo que quieras." : "Written with Amazon Bedrock. Edit anything."
                  : es ? "Borrador de demo listo para Bedrock. Edita lo que quieras." : "Demo draft, Bedrock-ready. Edit anything."}
              </p>
              <label className={hub.field}>
                <span>{es ? "Nombre de la campaña" : "Campaign name"}</span>
                <input
                  value={brief.campaignTitle}
                  onChange={(event) => setBrief({ ...brief, campaignTitle: event.target.value })}
                />
              </label>
              <div className={styles.hooks}>
                <span className={styles.fieldLabel}>{es ? "Hooks para los videos" : "Video hooks"}</span>
                {brief.hooks.slice(0, 4).map((h, i) => (
                  <label key={i} className={styles.hook}>
                    <span aria-hidden="true">{i + 1}</span>
                    <textarea
                      rows={1}
                      aria-label={`Hook ${i + 1}`}
                      value={h.script}
                      onChange={(event) =>
                        setBrief({
                          ...brief,
                          hooks: brief.hooks.map((x, j) => (j === i ? { ...x, script: event.target.value } : x)),
                        })
                      }
                    />
                  </label>
                ))}
              </div>
              <div className={styles.rules}>
                <div>
                  <span className={styles.fieldLabel}>{es ? "Aviso obligatorio" : "Required disclosure"}</span>
                  <strong>{brief.requiredDisclosure}</strong>
                </div>
                <div>
                  <span className={styles.fieldLabel}>{es ? "Llamada a la acción" : "Call to action"}</span>
                  <input
                    aria-label={es ? "Llamada a la acción" : "Call to action"}
                    value={brief.cta}
                    onChange={(event) => setBrief({ ...brief, cta: event.target.value })}
                  />
                </div>
              </div>
              <p className={styles.note}>
                {es
                  ? `La IA revisará cada video contra estos ${brief.dosAndDonts.dos.length + 2} requisitos. El brief completo queda en la campaña.`
                  : `AI will check every video against these ${brief.dosAndDonts.dos.length + 2} requirements. The full brief is saved with the campaign.`}
              </p>
            </section>
          )}

          {step === 2 && (
            <section className={styles.section} aria-labelledby="builder-step">
              <h1 id="builder-step">{es ? "Ajusta y lanza" : "Adjust and launch"}</h1>
              <div className={styles.group}>
                <span className={styles.fieldLabel}>{es ? "Nivel de creador" : "Creator tier"}</span>
                <div className={styles.tiers} role="radiogroup" aria-label={es ? "Nivel" : "Tier"}>
                  {TIERS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={tier === t}
                      className={`${styles.tier} ${tier === t ? styles.tierOn : ""}`}
                      onClick={() => setTier(t)}
                    >
                      <strong>{TIER_SPECS[t].label}</strong>
                      <span>
                        {chosenFormat === "canvas"
                          ? es ? `${formatUsd(TIER_SPECS[t].canvasBaseUsd)} al mes` : `${formatUsd(TIER_SPECS[t].canvasBaseUsd)} a month`
                          : es ? `${formatUsd(TIER_SPECS[t].ugcStandardUsd)} por video` : `${formatUsd(TIER_SPECS[t].ugcStandardUsd)} per video`}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              <div className={styles.group}>
                <span className={styles.fieldLabel}>{es ? "Redes" : "Networks"}</span>
                <div className={styles.platforms}>
                  {PLATFORMS.map((p) => {
                    const on = platforms.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        aria-pressed={on}
                        className={`${styles.platform} ${on ? styles.platformOn : ""}`}
                        onClick={() =>
                          setPlatforms((now) => (on ? (now.length > 1 ? now.filter((x) => x !== p) : now) : [...now, p]))
                        }
                      >
                        <PlatformMark platform={p} size={16} />
                        {PLATFORM_LABEL[p]}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className={styles.steppers}>
                {chosenFormat === "classic_ugc" ? (
                  <Counter
                    label={es ? "Videos por semana" : "Videos a week"}
                    value={videos}
                    min={1}
                    max={12}
                    onChange={setVideos}
                    es={es}
                  />
                ) : (
                  <div className={styles.fixed}>
                    <span className={styles.fieldLabel}>{es ? "Posts por creador" : "Posts per creator"}</span>
                    <strong>{es ? "30 al mes" : "30 a month"}</strong>
                  </div>
                )}
                <Counter
                  label={es ? "Creadores" : "Creators"}
                  value={creatorCount}
                  min={1}
                  max={4}
                  onChange={setCreators}
                  es={es}
                />
              </div>
            </section>
          )}

          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}

          <footer className={styles.footer}>
            {step > 0 ? (
              <button type="button" className={hub.quietBtn} onClick={() => setStep((step - 1) as Step)}>
                <ArrowLeft size={15} aria-hidden="true" />
                <span className={styles.backLabel}>{es ? "Atrás" : "Back"}</span>
              </button>
            ) : (
              <span />
            )}
            {step === 0 && (
              <button type="button" className={hub.primaryBtn} onClick={() => void draft()} disabled={drafting || !productUrl.trim()}>
                <Sparkles size={15} className={hub.limeAccent} aria-hidden="true" />
                {drafting ? (es ? "Escribiendo el brief..." : "Writing the brief...") : es ? "Escribir brief con IA" : "Write brief with AI"}
              </button>
            )}
            {step === 1 && (
              <div className={styles.footerRight}>
                <button type="button" className={hub.quietBtn} onClick={() => void draft()} disabled={drafting}>
                  <RefreshCw size={14} aria-hidden="true" />
                  {drafting ? (es ? "Escribiendo..." : "Writing...") : es ? "Otra versión" : "Another version"}
                </button>
                <button type="button" className={hub.primaryBtn} onClick={() => setStep(2)} disabled={!brief?.campaignTitle.trim()}>
                  {es ? "Siguiente" : "Next"}
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            )}
            {step === 2 && (
              <button type="button" className={hub.primaryBtn} onClick={() => void launch()} disabled={launching}>
                <Rocket size={15} className={hub.limeAccent} aria-hidden="true" />
                {launching
                  ? es ? "Guardando..." : "Saving..."
                  : es ? `Lanzar · ${formatUsd(cost.total)} por semana` : `Launch · ${formatUsd(cost.total)} a week`}
              </button>
            )}
          </footer>
        </main>

        <aside className={styles.rail} aria-label={es ? "Resumen" : "Summary"}>
          <span className={hub.overline}>{es ? "Resumen" : "Summary"}</span>
          <strong className={styles.railTitle}>{brief?.campaignTitle || profile.brandName}</strong>
          <dl className={styles.railList}>
            <div>
              <dt>{es ? "Formato" : "Format"}</dt>
              <dd>{chosenFormat === "canvas" ? "Canvas" : "Classic UGC"}</dd>
            </div>
            <div>
              <dt>{es ? "Nivel" : "Tier"}</dt>
              <dd>{spec.label}</dd>
            </div>
            <div>
              <dt>{chosenFormat === "canvas" ? (es ? "Posts" : "Posts") : es ? "Videos" : "Videos"}</dt>
              <dd>
                {chosenFormat === "canvas"
                  ? es ? `${creatorCount * 30} al mes` : `${creatorCount * 30} a month`
                  : es ? `${videos} por semana` : `${videos} a week`}
              </dd>
            </div>
            <div>
              <dt>{es ? "Redes" : "Networks"}</dt>
              <dd className={styles.railMarks}>
                {platforms.map((p) => (
                  <PlatformMark key={p} platform={p} size={14} />
                ))}
              </dd>
            </div>
          </dl>
          <dl className={styles.money}>
            <div>
              <dt>{es ? "A creadores" : "To creators"}</dt>
              <dd>{formatUsd(cost.pay)}</dd>
            </div>
            <div>
              <dt>{es ? "Comisión Onset 10 %" : "Onset fee 10%"}</dt>
              <dd>{formatUsd(cost.fee)}</dd>
            </div>
            <div>
              <dt>{es ? "Procesamiento 4.5 %" : "Processing 4.5%"}</dt>
              <dd>{formatUsd(cost.processing)}</dd>
            </div>
            <div className={styles.moneyTotal}>
              <dt>{es ? "Por semana" : "Per week"}</dt>
              <dd>{formatUsd(cost.total)}</dd>
            </div>
          </dl>
          {chosenFormat === "canvas" && (
            <p className={styles.railNote}>
              {es
                ? `Más bono de ${formatUsd(spec.canvasCpmUsd)} por cada 1K vistas, con tope.`
                : `Plus a ${formatUsd(spec.canvasCpmUsd)} bonus per 1K views, capped.`}
            </p>
          )}
          <p className={styles.protect}>
            <ShieldCheck size={15} aria-hidden="true" />
            <span>
              {es
                ? "Se cobra el Día 1, la IA revisa el Día 7 y se libera el Día 9. Si no hay entrega, se te reembolsa."
                : "Charged on Day 1, checked by AI on Day 7, released on Day 9. No delivery means a refund."}
            </span>
          </p>
        </aside>
      </div>
    </div>
  );
}

function Counter({
  label,
  value,
  min,
  max,
  onChange,
  es,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  es: boolean;
}) {
  return (
    <div className={styles.counter}>
      <span className={styles.fieldLabel}>{label}</span>
      <div>
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label={es ? `Menos ${label.toLowerCase()}` : `Fewer ${label.toLowerCase()}`}
        >
          <Minus size={14} aria-hidden="true" />
        </button>
        <output aria-live="polite">{value}</output>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          aria-label={es ? `Más ${label.toLowerCase()}` : `More ${label.toLowerCase()}`}
        >
          <Plus size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
