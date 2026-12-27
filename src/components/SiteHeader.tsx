"use client";

import { ViewTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "@/lib/i18n";
import { useAccount } from "@/lib/use-account";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { LandingHeader } from "./landing/LandingHeader";
import styles from "./SiteHeader.module.css";

export function SiteHeader() {
  const pathname = usePathname();
  const signedIn = useAccount().kind === "signed-in";
  const [locale] = useLocale();
  const es = locale === "es";

  if (pathname === "/" || pathname === "/for-creators") {
    return (
      <LandingHeader
        signedIn={signedIn}
        mode={pathname === "/for-creators" ? "creators" : "brands"}
      />
    );
  }
  if (
    pathname === "/login" ||
    pathname === "/terms" ||
    pathname === "/onboarding" ||
    pathname === "/brand-onboarding" ||
    pathname === "/app" ||
    pathname.startsWith("/app/")
  ) {
    return null;
  }

  const isCreatorContext = pathname.startsWith("/creator/");
  const switchHref = isCreatorContext ? "/for-creators" : "/";
  const switchLabel = isCreatorContext
    ? es
      ? "Soy creador"
      : "I'm a creator"
    : es
      ? "Soy una marca"
      : "I'm a brand";
  const accountLabel = signedIn
    ? es
      ? "Mi cuenta"
      : "My account"
    : es
      ? "Iniciar sesión"
      : "Sign in";

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <div className={styles.brandGroup}>
          <ViewTransition name="onset-brand" share="brand-morph" default="none">
            <Link
              href="/"
              transitionTypes={["nav-back"]}
              aria-label="Onset home"
              className={styles.logo}
            >
              <Image src="/onset.svg" alt="" width={34} height={34} />
              <span>Onset</span>
            </Link>
          </ViewTransition>
        </div>

        <div className={styles.actions}>
          <Link
            href={signedIn ? "/app" : "/login"}
            transitionTypes={["nav-forward"]}
            className={styles.backHome}
          >
            {accountLabel}
          </Link>
          <Link
            href={switchHref}
            transitionTypes={["nav-forward"]}
            className={styles.signInButton}
          >
            <span>{switchLabel}</span>
          </Link>
          <LanguageSwitcher compact />
        </div>
      </div>
    </header>
  );
}
