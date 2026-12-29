"use client";

import Link from "next/link";
import { ArrowRight, Camera, Check, Clapperboard, Music2 } from "lucide-react";
import { useLocale } from "@/lib/i18n";
import { Comparison } from "./Comparison";
import { Motion } from "./Motion";
import styles from "./Showcase.module.css";

const marks = [
  { name: "Parlate", path: "M3 13h5v13H3zM11 6h5v25h-5zM19 2h5v33h-5zM27 9h5v19h-5z" },
  { name: "Kora Fit", path: "M1 29 15 6h9L10 29zm13 0L28 6h7L22 29zm10 0 5-8 6 8z" },
  { name: "Luma Glow", path: "M18 0Q19 17 36 18Q19 19 18 36Q17 19 0 18Q17 17 18 0M6 0Q6 6 12 6Q6 6 6 12Q6 6 0 6Q6 6 6 0" },
  { name: "Pulse Brew", path: "M17 2a16 16 0 0 0-9 29C7 15 26 20 26 4Q22 2 17 2m2 32a16 16 0 0 0 9-29c1 16-18 11-18 27q4 2 9 2" },
  { name: "CloudFlow", path: "M1 17C2 7 15 3 23 8c5 0 9 2 12 9H1zm2 3h31l-4 4H7zm6 7h19l-5 4h-9z" },
];

// Illustrative activity for the public Orbit Notes example. Never customer analytics.
const viewsInThousands = [
  39, 45, 53, 59, 68, 79, 93, 103, 111, 124,
  136, 144, 152, 167, 181, 192, 211, 226, 235, 248.6,
];
const views = viewsInThousands[viewsInThousands.length - 1];
const payments = [
  { name: "Daniela R.", amount: 360 },
  { name: "Mariana G.", amount: 420 },
  { name: "Sofía M.", amount: 240 },
  { name: "Valentina C.", amount: 420 },
];
const channels = [
  { name: "TikTok", icon: Music2, count: 12 },
  { name: "Instagram Reels", icon: Camera, count: 8 },
  { name: "YouTube Shorts", icon: Clapperboard, count: 4 },
];
const totalVideos = channels.reduce((sum, row) => sum + row.count, 0);
const totalPaid = payments.reduce((sum, row) => sum + row.amount, 0);

const paidLabel = "$" + totalPaid.toLocaleString("en-US");

export function SampleMarks() {
  const [locale] = useLocale();
  const es = locale === "es";

  return (
    <div className={styles.samples}>
      <p>{es ? "Marcas de ejemplo en campaña" : "Sample campaign brands"}</p>
      <Motion>
        <div className={styles.mask}>
          <div className={styles.track}>
            {[0, 1].map((copy) => (
              <ul className={styles.marks} key={copy} aria-hidden={copy === 1}>
                {marks.map(({ name, path }) => (
                  <li key={name}>
                    <svg viewBox="0 0 36 36" fill="currentColor" aria-hidden="true"><path d={path} /></svg>
                    {name}
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      </Motion>
    </div>
  );
}

export function CampaignSnapshot() {
  const [locale] = useLocale();
  const es = locale === "es";

  return (
    <section id="campaign" aria-labelledby="campaign-title" className={styles.snapshot}>
      <h2 id="campaign-title">
        {es ? "Un mes de contenido con creadores." : "A month of creator content."}
      </h2>
      <p>
        {es
          ? "Explora una campaña de ejemplo para Orbit Notes en tres canales."
          : "Explore a sample campaign for Orbit Notes across three channels."}
      </p>
      <Comparison
        id="campaign-cards"
        label={es ? "Resultados de campaña" : "Campaign results"}
        className={styles.cards}
        options={[
          { name: es ? "Vistas" : "Views", value: `${views}K` },
          { name: es ? "Pagos" : "Payouts", value: paidLabel },
          { name: "Videos", value: String(totalVideos) },
        ]}
      >
        <article>
          <h3>
            <strong>{views}K</strong>
            {es ? "Vistas de video en 30 días" : "Video views in 30 days"}
          </h3>
          <Motion>
            <div className={styles.graph} aria-hidden="true">
              {viewsInThousands.map((value, index) => (
                <span key={value} style={{ height: `${(value / views) * 100}%`, animationDelay: `${index * 32}ms` }} />
              ))}
            </div>
          </Motion>
        </article>
        <article>
          <h3>
            <strong>{paidLabel}</strong>
            {es ? "Pagado a creadores" : "Paid to creators"}
          </h3>
          <Motion>
            <div className={styles.ledger}>
              <div className={styles.reel}>
                {[0, 1].map((copy) => (
                  <ul key={copy} aria-hidden={copy === 1}>
                    {payments.map(({ name, amount }) => (
                      <li className={styles.row} key={name}>
                        <div>
                          {name}
                          <small>
                            {es ? "Recibió" : "Received"} <b>${amount}</b>
                          </small>
                        </div>
                        <span className={styles.paid}>
                          <Check strokeWidth={3.2} size={14} aria-hidden="true" />{" "}
                          {es ? "Pagado" : "Paid"}
                        </span>
                      </li>
                    ))}
                  </ul>
                ))}
              </div>
            </div>
          </Motion>
        </article>
        <article>
          <h3>
            <strong>{totalVideos}</strong>
            {es ? "Videos publicados" : "Videos published"}
          </h3>
          <Motion>
            <ul className={styles.channels}>
              {channels.map(({ name, icon: Icon, count }, index) => (
                <li key={name} className={styles.row} style={{ animationDelay: `${index * 110}ms` }}>
                  <span className={styles.channelIcon}><Icon size={17} aria-hidden="true" /></span>
                  <div>
                    {name}
                    <div className={styles.bar} aria-hidden="true">
                      <span style={{ width: `${(100 * count) / totalVideos}%`, animationDelay: `${160 + index * 140}ms` }} />
                    </div>
                  </div>
                  <span className={styles.count}><Check size={14} strokeWidth={3.2} aria-hidden="true" />{count}</span>
                </li>
              ))}
            </ul>
          </Motion>
        </article>
      </Comparison>
      <p className={styles.caption}>
        {es ? "Datos ilustrativos · Sin pagos reales" : "Illustrative data · No real payouts"}
      </p>
      <Link className={styles.cta} href="/demo/brand">
        {es ? "Explorar el demo" : "Explore the demo"} <ArrowRight aria-hidden="true" size={20} />
      </Link>
    </section>
  );
}
