"use client";

import Image from "next/image";
import Link from "next/link";
import { useLocale } from "@/lib/i18n";
import { useAccount } from "@/lib/use-account";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import styles from "./SiteFooter.module.css";

export function SiteFooter() {
  const [locale] = useLocale();
  const signedIn = useAccount().kind === "signed-in";
  const es = locale === "es";

  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.topGrid}>
          <div className={styles.brandCol}>
            <Link href="/" className={styles.brandLink} aria-label="Onset home">
              <Image src="/onset.svg" alt="" width={30} height={30} />
              <span>Onset</span>
            </Link>
            <p className={styles.brandTagline}>
              {es
                ? "El estudio donde marcas y creadores planean, aprueban y escalan video corto sin hojas de cálculo."
                : "Where brands and creators plan, review, and scale short-form video without spreadsheets."}
            </p>
            <div className={styles.socialRow} aria-label="Supported networks">
              {(["tiktok", "instagram", "youtube", "facebook"] as const).map(
                (platform) => (
                  <span key={platform} className={styles.socialPill}>
                    <PlatformMark platform={platform} size={18} />
                    <span>
                      {platform === "tiktok"
                        ? "TikTok"
                        : platform === "instagram"
                          ? "Instagram"
                          : platform === "youtube"
                            ? "YouTube"
                            : "Facebook"}
                    </span>
                  </span>
                ),
              )}
            </div>
          </div>

          <div className={styles.col}>
            <h3 className={styles.colTitle}>
              {es ? "Para marcas" : "For brands"}
            </h3>
            <nav aria-label="Brands footer" className={styles.colList}>
              <Link href="/">
                {es ? "Onset para Marcas" : "Onset for Brands"}
              </Link>
              <Link href="/app/brand">Brand Hub</Link>
              <Link href="/creators">
                {es ? "Catálogo de creadores" : "Creator directory"}
              </Link>
              <Link href="/demo/brand">
                {es ? "Demo de marca" : "Brand demo"}
              </Link>
            </nav>
          </div>

          <div className={styles.col}>
            <h3 className={styles.colTitle}>
              {es ? "Para creadores" : "For creators"}
            </h3>
            <nav aria-label="Creators footer" className={styles.colList}>
              <Link href="/for-creators">
                {es ? "Onset para Creadores" : "Onset for Creators"}
              </Link>
              <Link href="/app/creator">Creator Studio</Link>
              <Link href="/app/creator/calendar">
                {es ? "Calendario de publicación" : "Posting calendar"}
              </Link>
              <Link href="/app/creator/analytics">
                {es ? "Métricas en vivo" : "Live analytics"}
              </Link>
              <Link href="/demo/creator">
                {es ? "Demo de creador" : "Creator demo"}
              </Link>
            </nav>
          </div>

          <div className={styles.col}>
            <h3 className={styles.colTitle}>
              {es ? "Plataforma" : "Platform"}
            </h3>
            <nav aria-label="Platform footer" className={styles.colList}>
              <Link href="/onboarding">
                {es ? "Crear cuenta" : "Get started"}
              </Link>
              <Link href={signedIn ? "/app" : "/login"}>
                {signedIn ? (es ? "Mi cuenta" : "My account") : es ? "Iniciar sesión" : "Sign in"}
              </Link>
              <Link href="/terms">
                {es ? "Términos y condiciones" : "Terms & Conditions"}
              </Link>
            </nav>
          </div>
        </div>

        <div className={styles.bottomBar}>
          <span>
            © 2026 Onset ·{" "}
            {es
              ? "Hecho para marcas y creadores de video corto."
              : "Built for brands and short-form video creators."}
          </span>
          <div className={styles.bottomRight}>
            <span className={styles.statusBadge}>
              <span className={styles.statusDot} aria-hidden="true" />
              <span>
                {es ? "Pagos semanales protegidos" : "Protected weekly payouts"}
              </span>
            </span>
            <LanguageSwitcher compact />
          </div>
        </div>
      </div>
    </footer>
  );
}
