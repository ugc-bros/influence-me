"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Check, Globe, Layers, Video } from "lucide-react";
import { TIER_SPECS } from "@/lib/domain";
import { useLocale } from "@/lib/i18n";
import controls from "@/components/OnsetSelect.module.css";
import styles from "./Workflow.module.css";

const STEPS_BY_LOCALE = {
  en: [
    {
      name: "Brief",
      title: "Start with your product link.",
      text: "Add your goal and talking points. Onset turns them into a creator brief.",
      action: "Create a brief",
      href: "/app/brand/campaigns/new",
    },
    {
      name: "Creators",
      title: "Find the right fit.",
      text: "Compare styles and rates. Book one video or a month of posts with Canvas.",
      action: "Browse the catalog",
      href: "/creators",
    },
    {
      name: "Review",
      title: "See exactly what changed.",
      text: "Compare both cuts in sync. Request edits or approve the video.",
      action: "Compare both cuts",
      href: "/demo/brand",
    },
  ],
  es: [
    {
      name: "Brief",
      title: "Empieza con el enlace de tu producto.",
      text: "Agrega tu objetivo y puntos clave. Onset los convierte en un brief listo para creadores.",
      action: "Crear un brief",
      href: "/app/brand/campaigns/new",
    },
    {
      name: "Creadores",
      title: "Encuentra el perfil ideal.",
      text: "Compara estilos y tarifas. Contrata un video o un mes completo de publicaciones con Canvas.",
      action: "Explorar el catálogo",
      href: "/creators",
    },
    {
      name: "Revisión",
      title: "Ve exactamente qué cambió.",
      text: "Compara ambos cortes sincronizados. Pide ajustes o aprueba el video en un clic.",
      action: "Comparar ambos cortes",
      href: "/demo/brand",
    },
  ],
} as const;

function StepPreview({ step, es }: { step: number; es: boolean }) {
  if (step === 0)
    return (
      <div className={styles.brief}>
        <div className={styles.address}>
          <Globe size={18} /> orbit-notes.example <Check size={18} />
        </div>
        <div className={styles.sheet}>
          <strong>Orbit Notes</strong>
          <span>{es ? "Brief de campaña" : "Campaign brief"}</span>
          {(es
            ? [
                "Abrir con etiqueta de anuncio #Ad",
                "Convertir notas en tres tareas",
                "Invitar a probarlo gratis",
              ]
            : [
                "Open with an ad disclosure",
                "Turn notes into three tasks",
                "Invite viewers to try it free",
              ]
          ).map((item) => (
            <div key={item}>
              <Check size={15} /> {item}
            </div>
          ))}
        </div>
      </div>
    );
  if (step === 1)
    return (
      <div className={styles.formats}>
        <div>
          <Video size={24} />
          <strong>Classic UGC</strong>
          <span>
            ${TIER_SPECS.silver.ugcStandardUsd} / video
          </span>
        </div>
        <div>
          <Layers size={24} />
          <strong>Canvas</strong>
          <span>
            ${TIER_SPECS.silver.canvasBaseUsd} /{" "}
            {es ? "mes + bono" : "month + bonus"}
          </span>
        </div>
        <small>
          {es ? "Tarifas de ejemplo Silver · USD" : "Sample Silver rates · USD"}
        </small>
      </div>
    );
  return (
    <div className={styles.shots}>
      {[1, 2].map((version) => (
        <div key={version}>
          <span>
            {version === 1
              ? "Original"
              : es
                ? "Revisión"
                : "Revision"}
          </span>
          <Image
            src={`/demo/orbit-v${version}.jpg`}
            alt=""
            width={540}
            height={960}
            unoptimized
          />
        </div>
      ))}
      <small>
        {es
          ? "Orbit Notes · Demo interactivo · 9 segundos"
          : "Orbit Notes · Hand-marked demo · 9 seconds"}
      </small>
    </div>
  );
}

export function Workflow() {
  const [locale] = useLocale();
  const es = locale === "es";
  const steps = STEPS_BY_LOCALE[locale];
  const [current, setCurrent] = useState(0);
  const step = steps[current];

  return (
    <section
      id="how-it-works"
      className={styles.workflow}
      aria-labelledby="workflow-title"
    >
      <p className={styles.kicker}>
        {es ? "Cómo funciona" : "How it works"}
      </p>
      <h2 id="workflow-title">
        {es
          ? "De un enlace de producto a un video aprobado."
          : "From a product link to an approved video."}
      </h2>
      <div
        className={`${controls.segments} ${styles.selector}`}
        role="group"
        aria-label={es ? "Pasos de campaña" : "Campaign steps"}
      >
        {steps.map((item, index) => (
          <button
            type="button"
            key={item.name}
            aria-pressed={current === index}
            aria-controls="step-example"
            onClick={() => setCurrent(index)}
          >
            <span>0{index + 1}</span> {item.name}
          </button>
        ))}
      </div>
      <div id="step-example" className={styles.panel} aria-live="polite">
        <div className={styles.copy} key={step.name}>
          <h3>{step.title}</h3>
          <p>{step.text}</p>
          <Link href={step.href}>
            {step.action} <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
        <div className={styles.preview} key={step.href}>
          <StepPreview step={current} es={es} />
        </div>
      </div>
    </section>
  );
}
