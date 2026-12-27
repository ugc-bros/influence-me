"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, ChevronDown } from "lucide-react";
import type { DisplayCurrency } from "@/lib/markets";
import { useLocale } from "@/lib/i18n";
import { TIER_SPECS, WEEKLY_CYCLE } from "@/lib/domain";
import { TierBadge } from "@/components/UiBadges";
import { BrandPricing } from "./BrandPricing";
import { Workflow } from "./Workflow";
import { SampleMarks, CampaignSnapshot } from "./Showcase";
import styles from "@/app/home.module.css";

function Questions({ es }: { es: boolean }) {
  const cycleEs = [
    { day: "Día 1", label: "Cargo semanal a la marca" },
    { day: "Día 7", label: "Revisión IA del brief + ventana de 48h" },
    { day: "Día 9", label: "Pago liberado al creador" },
  ];

  return (
    <section
      className={styles.questions}
      aria-label={es ? "Preguntas frecuentes" : "Frequently asked questions"}
    >
      <details>
        <summary>
          {es
            ? "¿Qué cuenta como una campaña activa?"
            : "What counts as an active campaign?"}{" "}
          <ChevronDown aria-hidden="true" />
        </summary>
        <p>
          {es
            ? "Cada contrato activo con un creador cuenta como una campaña. Con Basic puedes correr tres contratos al mismo tiempo, incluso con el mismo creador. Un brief abierto es una convocatoria a la que los creadores pueden aplicar."
            : "Each active contract with a creator counts as one campaign. With Basic you can run three contracts at once, even with the same creator. An open listing is a brief that creators can apply to."}
        </p>
      </details>

      <details id="rates">
        <summary>
          {es ? "¿Cuánto cobran los creadores?" : "What do creators charge?"}{" "}
          <ChevronDown aria-hidden="true" />
        </summary>
        <p>
          {es
            ? "Estas tarifas de ejemplo están en USD. Classic UGC se cobra por video. Canvas suma un bono por cada 1,000 vistas verificadas a una base mensual."
            : "These sample rates are in USD. Classic UGC is priced per video. Canvas adds a bonus for every 1,000 verified views to a monthly base rate."}
        </p>
        <ul className={styles.tiers}>
          {Object.values(TIER_SPECS).map((tier) => (
            <li key={tier.tier}>
              <TierBadge tier={tier.tier} />
              <p>
                <strong>${tier.ugcStandardUsd} / video</strong> (
                {tier.ugcBandUsd})
              </p>
              <p>
                {es
                  ? `Canvas desde $${tier.canvasBaseUsd} / mes + $${tier.canvasCpmUsd.toFixed(2)} por 1,000 vistas`
                  : `Canvas from $${tier.canvasBaseUsd} / month + $${tier.canvasCpmUsd.toFixed(2)} per 1,000 views`}
              </p>
              <p>
                {es ? "Comisión creador" : "Creator fee"} · {tier.creatorFeePct}
                %
              </p>
              <p>{tier.requirement}</p>
            </li>
          ))}
        </ul>
      </details>

      <details id="cycle">
        <summary>
          {es
            ? "¿Cómo funcionan los pagos semanales?"
            : "How would weekly payments work?"}{" "}
          <ChevronDown aria-hidden="true" />
        </summary>
        <p>
          {es
            ? "Este es un calendario de pagos de ejemplo. No se mueven fondos reales en el demo."
            : "This is an example payment schedule. No funds move in the demo."}
        </p>
        <ol className={styles.schedule}>
          {(es ? cycleEs : WEEKLY_CYCLE).map((step) => (
            <li key={step.day}>
              <strong>{step.day}</strong>
              {step.label}
            </li>
          ))}
        </ol>
      </details>

      <details>
        <summary>
          {es
            ? "¿Puedo probar el lado de creadores?"
            : "Can I try the creator side?"}{" "}
          <ChevronDown aria-hidden="true" />
        </summary>
        <p>
          {es ? (
            <>
              Sí. <Link href="/demo/creator">Abre el demo de creador</Link> para
              ver las notas de la marca, enviar una revisión y cambiar de rol sin
              crear cuenta.
            </>
          ) : (
            <>
              Yes. <Link href="/demo/creator">Open the creator demo</Link> to see
              the brand’s notes, submit a revision and switch roles without an
              account.
            </>
          )}
        </p>
      </details>
    </section>
  );
}

export function BrandLandingClient({
  initialCurrency,
}: {
  initialCurrency: DisplayCurrency;
}) {
  const [locale] = useLocale();
  const es = locale === "es";

  return (
    <div className={styles.home}>
      <section aria-labelledby="hero-title" className={styles.hero}>
        {es ? (
          <h1 id="hero-title">
            Muestra tus productos y vende más fácil con video de creadores
            <span>.</span>
          </h1>
        ) : (
          <h1 id="hero-title">
            Show your products and sell faster with creator video<span>.</span>
          </h1>
        )}
        <p className={styles.lede}>
          {es
            ? "Convierte tu producto en videos UGC y reels que venden, compara cada corte lado a lado y escala tus ventas sin hojas de cálculo."
            : "Turn your product link into UGC and daily reels that sell, compare every revision side by side, and grow sales without spreadsheets."}
        </p>
        <div className={styles.actions}>
          <p>{es ? "Para marcas y agencias" : "For brands and agencies"}</p>
          <Link
            href="/demo/brand"
            transitionTypes={["nav-forward"]}
            className={styles.primary}
          >
            {es ? "Probar como marca" : "Try as brand"}{" "}
            <ArrowRight size={21} aria-hidden="true" />
          </Link>
          <p>
            {es ? "Sin registro. " : "No sign-up needed. "}
            <Link href="/demo/creator" transitionTypes={["nav-forward"]}>
              {es ? "Probar como creador" : "Try as creator"}{" "}
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </p>
        </div>
        <SampleMarks />
      </section>

      <CampaignSnapshot />

      <div className={styles.content}>
        <Workflow />
        <section
          id="pricing"
          className={styles.pricing}
          aria-labelledby="pricing-title"
        >
          <h2 id="pricing-title">
            {es ? "Planes para marcas." : "Plans for brands."}
          </h2>
          <BrandPricing initialCurrency={initialCurrency} />
        </section>
        <Questions es={es} />
        <section className={styles.closer} aria-labelledby="closer-title">
          <h2 id="closer-title">
            {es ? "¿Qué vas a crear ahora?" : "What are you making next?"}
          </h2>
          <Link
            className={styles.primary}
            href="/app/brand/campaigns/new"
            transitionTypes={["nav-forward"]}
          >
            {es ? "Crear un brief" : "Create a brief"}{" "}
            <ArrowRight size={21} aria-hidden="true" />
          </Link>
        </section>
      </div>
    </div>
  );
}
