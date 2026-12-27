"use client";

// The pieces of the onboarding that the creator demo and the real accounts share.

import { useEffect, useRef, useState, ViewTransition, type ReactNode, type Ref } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Clapperboard,
  Layers,
  TrendingUp,
} from "lucide-react";
import type { Text } from "@/lib/creator-onboarding";
import { quoteForPeriod, type PlanMonths } from "@/lib/domain";
import { useLocale } from "@/lib/i18n";
import {
  currencies,
  currencyForCountry,
  currencyOptions,
  detectBrowserCurrency,
  type DisplayCurrency,
} from "@/lib/markets";
import rates from "@/lib/reference-rates.json";
import type { CreatorPlanId } from "@/lib/workspace-preview";
import { OnsetSelect } from "@/components/OnsetSelect";
import { OnsetMark } from "@/components/ui";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { OptionCards } from "./OptionCards";
import styles from "./CreatorOnboarding.module.css";

export type CreatorFocusId = "grow_personal" | "ugc_deals" | "multi_brand";

export const STEP_EASE = [0.22, 1, 0.36, 1] as const;

export const STEP_VARIANTS = {
  enter: (dir: "forward" | "back") => ({
    opacity: 0,
    x: dir === "forward" ? 30 : -30,
    scale: 0.992,
    filter: "blur(3px)",
  }),
  center: {
    opacity: 1,
    x: 0,
    scale: 1,
    filter: "blur(0px)",
    transition: {
      duration: 0.27,
      ease: STEP_EASE,
    },
  },
  exit: (dir: "forward" | "back") => ({
    opacity: 0,
    x: dir === "forward" ? -24 : 24,
    scale: 0.992,
    filter: "blur(3px)",
    transition: {
      duration: 0.16,
      ease: STEP_EASE,
    },
  }),
};

const FOCUS_OPTIONS: {
  id: CreatorFocusId;
  icon: typeof TrendingUp;
  tagEn: string;
  tagEs: string;
  titleEn: string;
  titleEs: string;
  subEn: string;
  subEs: string;
  iconBg: string;
  iconColor: string;
  recommendedPlan: CreatorPlanId;
}[] = [
  {
    id: "grow_personal",
    icon: TrendingUp,
    tagEn: "Creator",
    tagEs: "Creador",
    titleEn: "Grow my personal creator brand",
    titleEs: "Crecer mi marca personal",
    subEn: "Plan 4 networks, use AI best hours, and share a live Media Kit.",
    subEs: "Programa en 4 redes, usa horarios IA y comparte tu Media Kit.",
    iconBg: "linear-gradient(135deg, #eef3ff 0%, #dfe9ff 100%)",
    iconColor: "#2948e8",
    recommendedPlan: "pro",
  },
  {
    id: "ugc_deals",
    icon: Clapperboard,
    tagEn: "UGC Deals",
    tagEs: "Campañas UGC",
    titleEn: "Win paid UGC brand deals",
    titleEs: "Cerrar campañas pagadas de UGC",
    subEn: "Apply to open briefs, run AI checks, and get paid on Day 9.",
    subEs: "Postúlate a briefs, revisa con IA y cobra seguro el Día 9.",
    iconBg: "linear-gradient(135deg, #ecfdf5 0%, #d8fae8 100%)",
    iconColor: "#0f766e",
    recommendedPlan: "starter",
  },
  {
    id: "multi_brand",
    icon: Layers,
    tagEn: "Studio Team",
    tagEs: "Equipo Studio",
    titleEn: "Manage multiple brand profiles",
    titleEs: "Administrar varios perfiles y equipo",
    subEn: "Run up to 10 profiles with editors, approvals, and Auto-Flows.",
    subEs: "Opera hasta 10 perfiles con editores, aprobaciones y Flows.",
    iconBg: "linear-gradient(135deg, #f3efff 0%, #e7dfff 100%)",
    iconColor: "#5b3df5",
    recommendedPlan: "studio",
  },
];

const PLAN_CATALOG: Record<
  CreatorPlanId,
  {
    USD: Record<PlanMonths, number>;
    MXN: Record<PlanMonths, number>;
  }
> = {
  starter: {
    USD: { 1: 9, 6: 46, 12: 86 },
    MXN: { 1: 149, 6: 749, 12: 1390 },
  },
  pro: {
    USD: { 1: 19, 6: 99, 12: 182 },
    MXN: { 1: 299, 6: 1549, 12: 2890 },
  },
  studio: {
    USD: { 1: 39, 6: 199, 12: 374 },
    MXN: { 1: 649, 6: 3290, 12: 6190 },
  },
};

function computePlanQuote(
  planId: CreatorPlanId,
  currency: DisplayCurrency,
  months: PlanMonths,
) {
  const entry = PLAN_CATALOG[planId];
  if (currency === "USD" || currency === "MXN") {
    const table = entry[currency];
    return quoteForPeriod(table[1], table[months], months);
  }
  const rate = rates[currency].rate;
  return quoteForPeriod(
    Math.round(entry.USD[1] * rate),
    Math.round(entry.USD[months] * rate),
    months,
  );
}

function formatMoney(currency: DisplayCurrency, value: number): string {
  return (
    currencies[currency].symbol +
    value.toLocaleString("en-US", {
      minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
      maximumFractionDigits: 2,
    })
  );
}

const planOptions = (es: boolean): {
  id: CreatorPlanId;
  name: string;
  subtitle: string;
  tag?: string;
  featured?: boolean;
  bullets: string[];
}[] => [
  {
    id: "starter",
    name: "Starter",
    subtitle: es
      ? "Hasta 2 perfiles completos con constancia."
      : "Up to 2 complete profiles consistently.",
    bullets: es
      ? [
          "Hasta 2 perfiles (4 redes c/u)",
          "10 publicaciones programadas / mes",
          "Métricas de los últimos 30 días",
          "Media Kit público en vivo",
          "Briefs abiertos y pagos Día 9",
        ]
      : [
          "Up to 2 profiles (4 networks each)",
          "10 scheduled posts / month",
          "30-day channel analytics",
          "Live public Media Kit",
          "Open briefs & Day-9 payouts",
        ],
  },
  {
    id: "pro",
    name: "Pro",
    subtitle: es
      ? "Automatiza respuestas y crece con IA."
      : "Automate replies and grow with AI.",
    tag: es ? "Más popular" : "Most popular",
    featured: true,
    bullets: es
      ? [
          "Hasta 4 perfiles (4 redes c/u)",
          "Publicaciones ilimitadas y colas",
          "Mejores días y horas con IA",
          "Auto-respuestas + Inbox unificado",
          "Hooks, captions y revisión IA",
        ]
      : [
          "Up to 4 profiles (4 networks each)",
          "Unlimited posts & smart queues",
          "AI best posting days & hours",
          "Auto-replies + unified Inbox",
          "Unlimited AI hooks & brief checks",
        ],
  },
  {
    id: "studio",
    name: "Studio",
    subtitle: es
      ? "Escala campañas con editores y equipo."
      : "Scale campaigns with editors & team.",
    bullets: es
      ? [
          "Hasta 10 perfiles (40 redes)",
          "Hasta 3 colaboradores con aprobación",
          "IA ilimitada y Flows sin límite",
          "Competidores y reportes",
          "Media Kits con marca y PDF",
        ]
      : [
          "Up to 10 profiles (40 channels)",
          "Up to 3 collaborators with approvals",
          "Unlimited AI & Flows",
          "Competitor tracking & reports",
          "Branded Media Kits & PDF export",
        ],
  },
];

export function formatPlanPrice(
  id: CreatorPlanId,
  currency: DisplayCurrency,
  months: PlanMonths,
  es: boolean,
): {
  amount: string;
  unit: string;
  saving: string | null;
} {
  const quote = computePlanQuote(id, currency, months);
  const saving =
    months > 1 && quote.savings > 0
      ? `${es ? "Ahorra" : "Save"} ${formatMoney(currency, quote.savings)}`
      : null;
  return {
    amount: formatMoney(currency, quote.monthly),
    unit: `${currency} / ${es ? "mes" : "mo"}`,
    saving,
  };
}

/** The currency of the plan prices: the browser's, then the country's, until one is chosen. */
export function usePlanCurrency(initial: DisplayCurrency) {
  const [currency, setCurrency] = useState<DisplayCurrency>(initial);
  const [manual, setManual] = useState(false);

  // Auto-detect browser currency when server defaulted to USD
  useEffect(() => {
    if (initial !== "USD" || manual) return;
    const detected = detectBrowserCurrency();
    if (!detected || detected === "USD") return;
    const timer = window.setTimeout(() => setCurrency(detected), 0);
    return () => window.clearTimeout(timer);
  }, [initial, manual]);

  function chooseCurrency(next: DisplayCurrency) {
    setCurrency(next);
    setManual(true);
    document.cookie = `onset-currency=${next}; Path=/; Max-Age=15552000; SameSite=Lax`;
  }

  function followCountry(code: string) {
    if (!manual && code) setCurrency(currencyForCountry(code));
  }

  return { currency, chooseCurrency, followCountry };
}

export const SignInLink = ({ href }: { href: string }) => (
  <Link href={href} className="mt-3 block text-center text-sm text-white/80 underline underline-offset-2 hover:text-white">
    {useLocale()[0] === "es" ? "Ya tengo cuenta: iniciar sesión" : "I have an account: sign in"}
  </Link>
);

/** The title of a step. It takes the focus when the step opens, but not when the page does. */
export function Title({ focus, children }: { focus: boolean; children: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) heading.current?.focus({ preventScroll: true });
  }, [focus]);
  return <h1 ref={heading} tabIndex={-1} className="outline-none">{children}</h1>;
}

/** What shows until the account loads: `code` is why it could not. */
export function Loading({ code, what, onRetry }: { code?: string; what: Text; onRetry: () => void }) {
  const es = useLocale()[0] === "es";
  // The site asks for the terms in a dialog of its own, and reloads the page once they are accepted.
  if (!code || code === "terms_pending") {
    return (
      <p role="status" className="px-4 py-14 text-center text-sm text-ink-muted">
        {code
          ? es ? "Acepta los términos del servicio para continuar." : "Accept the terms of service to continue."
          : es ? `Cargando ${what[1]}...` : `Loading ${what[0]}...`}
      </p>
    );
  }
  return (
    <div className="space-y-4 px-4 py-14 text-center">
      <p role="alert" className="text-error">{es ? `No pudimos cargar ${what[1]}.` : `We could not load ${what[0]}.`}</p>
      <button type="button" className="btn btn-secondary" onClick={onRetry}>
        {es ? "Intentar de nuevo" : "Try again"}
      </button>
    </div>
  );
}

/** The white panel. It shares its name with the card of /login, so one grows into the other. */
const Canvas = ({ children }: { children: ReactNode }) => (
  <ViewTransition name="auth-card" share="card-open" default="none">
    <div className={styles.canvasWrap}>{children}</div>
  </ViewTransition>
);

/** The onboarding before its steps are known: what loads appears in it, instead of on a blank page. */
export function SetupFrame({ children }: { children: ReactNode }) {
  return (
    <div className={styles.shell}>
      <aside className={styles.rail}>
        <div className={styles.railTop}>
          <span className={styles.railBrand}><OnsetMark size={28} tone="dark" /><span>Onset</span></span>
        </div>
      </aside>
      <Canvas><div className={`${styles.stage} ${styles.stageWaiting}`}>{children}</div></Canvas>
    </div>
  );
}

/** Fades from loading to loaded. Give each phase its key, and change it inside startTransition. */
export const SetupPhase = ({ children }: { children: ReactNode }) => (
  <ViewTransition enter="screen-open" exit="screen-open" default="none"><div>{children}</div></ViewTransition>
);

export function Shell({ steps, step, isDone, canOpen, onOpen, onBack, exit, brand = false, onSwitchRole, signInHref, stageRef, children }: {
  steps: string[];
  step: number;
  isDone: (index: number) => boolean;
  canOpen: (index: number) => boolean;
  onOpen: (index: number) => void;
  /** Without it, or in the first step, the bar has the way out. */
  onBack?: () => void;
  exit: false | { href: string; label: string; confirm?: string };
  /** Whose onboarding it is: a brand's, or else a creator's. */
  brand?: boolean;
  onSwitchRole?: () => void;
  /** For who already has an account, while they see the demo. */
  signInHref?: string;
  stageRef?: Ref<HTMLElement>;
  children: ReactNode;
}) {
  const [locale] = useLocale();
  const es = locale === "es";
  const progressPct = Math.round(((step + 1) / steps.length) * 100);
  return (
    <div className={styles.shell}>
      {/* Slim, Clean Obsidian-Cobalt Sidebar */}
      <aside className={styles.rail} aria-label={brand ? "Brand onboarding steps" : "Creator onboarding steps"}>
        <div className={styles.railHeader}>
          <div className={styles.railTop}>
            <Link href={brand ? "/" : "/for-creators"} className={styles.railBrand}>
              <OnsetMark size={28} tone="dark" />
              <span>Onset</span>
            </Link>
          </div>

          <div className={styles.progressBlock}>
            <div className={styles.progressMeta}>
              <span>{es ? "Configuración" : "Setup"}</span>
              <strong>
                {step + 1} / {steps.length}
              </strong>
            </div>
            <div className={styles.progressTrack} aria-hidden="true">
              <div
                className={styles.progressFill}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        <nav className={styles.stepList} aria-label="Progress">
          {steps.map((label, idx) => {
            const active = step === idx;
            const done = isDone(idx);
            const canJump = canOpen(idx);
            return (
              <button
                key={label}
                type="button"
                disabled={!canJump}
                aria-current={active ? "step" : undefined}
                onClick={() => onOpen(idx)}
                className={[
                  styles.stepBtn,
                  active ? styles.stepBtnActive : "",
                  done ? styles.stepBtnDone : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                {active && (
                  <motion.span
                    layoutId="creator-rail-active"
                    className={styles.stepActiveBg}
                    transition={{ type: "spring", stiffness: 460, damping: 36 }}
                    aria-hidden="true"
                  />
                )}
                <span className={styles.stepDot} aria-hidden="true">
                  {done ? <Check size={13} strokeWidth={3} /> : idx + 1}
                </span>
                <span className={styles.stepLabel}>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className={styles.railFooter}>
          {onSwitchRole && <button
            type="button"
            onClick={onSwitchRole}
            className={styles.switchBrandBtn}
          >
            <span>
              {brand
                ? es ? "¿Eres creador?" : "Joining as a creator?"
                : es ? "¿Eres una marca?" : "Joining as a brand?"}
            </span>
            <ChevronRight size={15} />
          </button>}
          {signInHref && <SignInLink href={signInHref} />}
        </div>
      </aside>

      {/* Open, Calm SideShift-Inspired White Canvas */}
      <Canvas>
        <header className={styles.topBar}>
          <div className={styles.topBarLeft}>
            <AnimatePresence mode="wait" initial={false}>
              {step > 0 && onBack ? (
                  <motion.button
                    key="creator-back-step"
                    type="button"
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -6 }}
                    transition={{ duration: 0.16, ease: STEP_EASE }}
                    onClick={onBack}
                    className={styles.topBackBtn}
                  >
                    <ArrowLeft size={15} />
                    <span>{es ? "Atrás" : "Back"}</span>
                  </motion.button>
                ) : (
                  exit && <motion.div
                    key="creator-back-home"
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -6 }}
                    transition={{ duration: 0.16, ease: STEP_EASE }}
                  >
                    <Link
                      href={exit.href}
                      onNavigate={(event) => {
                        if (exit.confirm && !window.confirm(exit.confirm)) event.preventDefault();
                      }}
                      transitionTypes={[exit.href === "/login" ? "setup-back" : "nav-back"]}
                      className={styles.topBackBtn}
                    >
                      <ArrowLeft size={15} />
                      <span>
                        {exit.label}
                      </span>
                    </Link>
                  </motion.div>
                )}
            </AnimatePresence>
          </div>
          <LanguageSwitcher compact />
        </header>

        <main ref={stageRef} className={styles.stage}>
          {children}
        </main>
      </Canvas>
    </div>
  );
}

export function FocusOptions({ focus, onPick }: { focus: CreatorFocusId | null; onPick: (id: CreatorFocusId) => void }) {
  const es = useLocale()[0] === "es";
  return (
    <div className={styles.focusSection}>
      <div className={styles.sectionPrompt}>
        <strong>
          {es ? "Tu enfoque principal" : "Your primary goal"}{" "}
          <span>*</span>
        </strong>
        <small>
          {es
            ? "Elige una opción para avanzar al instante."
            : "Pick one option to continue right away."}
        </small>
      </div>
      <OptionCards
        chosen={focus}
        onPick={onPick}
        options={FOCUS_OPTIONS.map(({ id, icon, iconBg, iconColor, ...text }) => ({
          id, icon, iconBg, iconColor,
          title: es ? text.titleEs : text.titleEn,
          tag: es ? text.tagEs : text.tagEn,
          sub: es ? text.subEs : text.subEn,
        }))}
      />
    </div>
  );
}

export function PlanPicker({ plan, onPlan, months, onMonths, currency, onCurrency, focus, interest = false }: {
  plan: CreatorPlanId | null;
  onPlan: (plan: CreatorPlanId) => void;
  months: PlanMonths;
  onMonths: (months: PlanMonths) => void;
  currency: DisplayCurrency;
  onCurrency: (currency: DisplayCurrency) => void;
  focus: CreatorFocusId | null;
  /** The choice is only an interest, so nothing here says that a trial starts. */
  interest?: boolean;
}) {
  const [locale] = useLocale();
  const es = locale === "es";
  const recommendedPlanId: CreatorPlanId =
    focus === "multi_brand"
      ? "studio"
      : focus === "ugc_deals"
        ? "starter"
        : "pro";

  const selectLabel = (name: string) =>
    interest
      ? es ? `Me interesa ${name}` : `Interested in ${name}`
      : es ? `14 días gratis · ${name}` : `14 days free · ${name}`;
  const isWideCurrency = ["ARS", "CLP", "COP"].includes(currency);
  return (
    <>
      <div className={styles.packageToolbar}>
        <div
          className={styles.cycleTabs}
          role="tablist"
          aria-label={es ? "Periodo de pago" : "Billing period"}
        >
          {(
            [
              { id: 1 as PlanMonths, en: "Monthly", es: "Mensual" },
              { id: 6 as PlanMonths, en: "6 months", es: "6 meses" },
              {
                id: 12 as PlanMonths,
                en: "Annual",
                es: "Anual",
                badge: "-20%",
              },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={months === item.id}
              onClick={() => onMonths(item.id)}
              className={[
                styles.cycleTab,
                months === item.id ? styles.cycleTabActive : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <span>{es ? item.es : item.en}</span>
              {"badge" in item && (
                <span className={styles.cycleBadge}>
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        <OnsetSelect<DisplayCurrency>
          id="onboarding-plan-currency"
          label={es ? "Moneda del plan" : "Plan currency"}
          variant="pill"
          value={currency}
          onChange={onCurrency}
          options={currencyOptions}
        />
      </div>

      <div className={styles.planGrid}>
        {planOptions(es).map((item) => {
          const active = plan === item.id;
          const isGoalMatch =
            focus !== null && recommendedPlanId === item.id;
          const badgeText = isGoalMatch
            ? es
              ? "Ideal para tu meta"
              : "Best for your goal"
            : item.tag;
          const price = formatPlanPrice(item.id, currency, months, es);
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => onPlan(item.id)}
              className={[
                styles.planCard,
                item.featured ? styles.planCardFeatured : "",
                active ? styles.planCardSelected : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <div className={styles.planCardHead}>
                <div className={styles.planTitleRow}>
                  <strong className={styles.planName}>
                    {item.name}
                  </strong>
                  {badgeText && (
                    <span
                      className={
                        item.featured
                          ? styles.popularBadgeDark
                          : styles.matchBadgeLight
                      }
                    >
                      {badgeText}
                    </span>
                  )}
                </div>
                <p className={styles.planSub}>{item.subtitle}</p>
              </div>

              <div className={styles.planPriceBlock}>
                <div className={styles.planPriceRow}>
                  <span
                    className={[
                      styles.planPrice,
                      isWideCurrency ? styles.planPriceCompact : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    {price.amount}
                  </span>
                  <span className={styles.planUnit}>
                    {price.unit}
                  </span>
                </div>

                {/* Fixed-height sub-row so switching periods NEVER moves the layout */}
                <div className={styles.planSubMetaRow}>
                  {price.saving ? (
                    <>
                      <span className={styles.savingPill}>
                        {price.saving}
                      </span>
                      {!interest && <span className={styles.trialSubText}>
                        · {es ? "14 días gratis" : "14 days free"}
                      </span>}
                    </>
                  ) : (
                    !interest && <span className={styles.trialPill}>
                      {es ? "14 días gratis incluidos" : "14-day free trial"}
                    </span>
                  )}
                </div>
              </div>

              <ul className={styles.planList}>
                {item.bullets.map((bullet) => (
                  <li key={bullet}>
                    <Check
                      size={16}
                      className={styles.planBulletIcon}
                    />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>

              <span
                className={[
                  styles.planSelectBar,
                  active ? styles.planSelectBarOn : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                {active ? (
                  <>
                    <Check size={15} strokeWidth={2.8} />
                    <span>{selectLabel(item.name)}</span>
                  </>
                ) : (
                  selectLabel(item.name)
                )}
              </span>
            </button>
          );
        })}
      </div>

    </>
  );
}
