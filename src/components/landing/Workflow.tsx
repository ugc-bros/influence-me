"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Check, Globe, Layers, Video } from "lucide-react";
import { TIER_SPECS } from "@/lib/domain";
import styles from "./Workflow.module.css";

const steps = [
  {
    name: "Brief",
    title: "Start with your product link.",
    text: "Set the goal, choose the shots you need and tell creators what to say. Onset turns those details into a brief you can share.",
    action: "Open Brand Studio",
    href: "/brand",
  },
  {
    name: "Creators",
    title: "Find the right fit.",
    text: "Compare creators by niche, language and rate. Book a single UGC video or plan a month of posts with Canvas.",
    action: "Browse the catalog",
    href: "/creators",
  },
  {
    name: "Review",
    title: "See exactly what changed.",
    text: "Jump to the same second in both cuts. Check the opening disclosure and the final offer, then request an edit or approve the revision.",
    action: "Compare both cuts",
    href: "/demo/brand",
  },
];

function StepPreview({ step }: { step: number }) {
  if (step === 0) return (
    <div className={styles.brief}>
      <div className={styles.address}><Globe size={18} /> orbit-notes.example <Check size={18} /></div>
      <div className={styles.sheet}>
        <strong>Orbit Notes</strong>
        <span>Campaign brief</span>
        {["Open with an ad disclosure", "Turn notes into three tasks", "Invite viewers to try it free"].map((item) => (
          <div key={item}><Check size={15} /> {item}</div>
        ))}
      </div>
    </div>
  );
  if (step === 1) return (
    <div className={styles.formats}>
      <div>
        <Video size={24} />
        <strong>Classic UGC</strong>
        <span>${TIER_SPECS.silver.ugcStandardUsd} / video</span>
      </div>
      <div>
        <Layers size={24} />
        <strong>Canvas</strong>
        <span>${TIER_SPECS.silver.canvasBaseUsd} / month + bonus</span>
      </div>
      <small>Sample Silver rates · USD</small>
    </div>
  );
  return (
    <div className={styles.shots}>
      {[1, 2].map((version) => (
        <div key={version}>
          <span>{version === 1 ? "Original" : "Revision"}</span>
          <Image src={`/demo/orbit-v${version}.jpg`} alt="" width={540} height={960} unoptimized />
        </div>
      ))}
      <small>Orbit Notes · Hand-marked demo · 9 seconds</small>
    </div>
  );
}

export function Workflow() {
  const [current, setCurrent] = useState(0);
  const step = steps[current];

  return (
    <section id="how-it-works" className={styles.workflow} aria-labelledby="workflow-title">
      <p className={styles.kicker}>How it works</p>
      <h2 id="workflow-title">From a product link to an approved video.</h2>
      <div className={styles.selector} role="group" aria-label="Campaign steps">
        {steps.map((item, index) => (
          <button type="button" key={item.name} aria-pressed={current === index}
            aria-controls="step-example" onClick={() => setCurrent(index)}>
            <span>0{index + 1}</span> {item.name}
          </button>
        ))}
      </div>
      <div id="step-example" className={styles.panel} aria-live="polite">
        <div className={styles.copy} key={step.name}>
          <h3>{step.title}</h3>
          <p>{step.text}</p>
          <Link href={step.href}>{step.action} <ArrowRight size={18} aria-hidden="true" /></Link>
        </div>
        <div className={styles.preview} key={step.href}>
          <StepPreview step={current} />
        </div>
      </div>
    </section>
  );
}
