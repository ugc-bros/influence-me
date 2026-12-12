import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { CatalogRetry } from "@/components/CatalogRetry";
import type { CatalogResult } from "@/lib/creator-catalog";
import styles from "./Showcase.module.css";

// Both the illustrations and the portraits belong only to the local demo.
const marks = [
  { name: "Parlate", path: "M3 13h5v13H3zM11 6h5v25h-5zM19 2h5v33h-5zM27 9h5v19h-5z" },
  { name: "Kora Fit", path: "M1 29 15 6h9L10 29zm13 0L28 6h7L22 29zm10 0 5-8 6 8z" },
  { name: "Luma Glow", path: "M18 0Q19 17 36 18Q19 19 18 36Q17 19 0 18Q17 17 18 0M6 0Q6 6 12 6Q6 6 6 12Q6 6 0 6Q6 6 6 0" },
  { name: "Pulse Brew", path: "M17 2a16 16 0 0 0-9 29C7 15 26 20 26 4Q22 2 17 2m2 32a16 16 0 0 0 9-29c1 16-18 11-18 27q4 2 9 2" },
  { name: "CloudFlow", path: "M1 17C2 7 15 3 23 8c5 0 9 2 12 9H1zm2 3h31l-4 4H7zm6 7h19l-5 4h-9z" },
];

const portraits = new Map([
  ["daniela-ugc", "0%"], ["mariana-fit", "-100%"],
  ["sofia-apps", "-200%"], ["valentina-tech", "-300%"],
]);

export function SampleMarks() {
  return (
    <div className={styles.samples}>
      <p>Brands in our sample portfolios</p>
      <ul className={styles.marks}>
        {marks.map(({ name, path }) => (
          <li key={name}>
            <svg width="36" height="36" viewBox="0 0 36 36" fill="currentColor" aria-hidden="true"><path d={path} /></svg>
            {name}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Showcase({ catalog }: { catalog: CatalogResult }) {
  return (
    <section className={styles.showcase} aria-labelledby="creators-title" id="featured">
      <div className={styles.head}>
        <div>
          <h2 id="creators-title">Meet the creators.</h2>
          <p>{catalog.source === "demo"
            ? "Demo profiles with fictional creators and sample rates in USD."
            : "Browse portfolios, compare rates and find a style that fits your product."}</p>
        </div>
        <Link className={styles.browse} href="/creators">Browse portfolios <ArrowRight size={19} aria-hidden="true" /></Link>
      </div>
      {catalog.source === "error" ? <CatalogRetry /> : catalog.creators.length === 0 ? (
        <p className={styles.empty}>No public profiles yet.</p>
      ) : (
        <div className={styles.grid}>
          {catalog.creators.map((creator) => {
            const portrait = catalog.source === "demo" ? portraits.get(creator.handle) : undefined;
            return (
              <Link href={`/creator/${creator.handle}`} key={creator.handle} className={styles.card}>
                {portrait ? (
                  <span className={styles.frame}>
                    <Image src="/demo/creator-stills.webp" alt="" width={1536} height={1024}
                      unoptimized style={{ left: portrait }} />
                  </span>
                ) : (
                  <span className={styles.monogram} aria-hidden="true">{creator.displayName.slice(0, 1)}</span>
                )}
                <span className={styles.details}>
                  <strong>{creator.displayName}</strong>
                  <span>{creator.niches.slice(0, 2).join(" · ")}</span>
                  <span>From ${creator.ugcRateUsd} / video</span>
                </span>
                <span className={styles.arrow}><ArrowUpRight size={20} aria-hidden="true" /></span>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
