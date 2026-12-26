"use client";

import { useEffect, useRef, useState, ViewTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronDown, Menu, X } from "lucide-react";
import { useLocale, type Locale } from "@/lib/i18n";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import styles from "./Header.module.css";

export type LandingHeaderMode = "brands" | "creators";

interface NavLinkItem {
  href: string;
  label: string;
}

interface NavEntry {
  label: string;
  href?: string;
  links?: NavLinkItem[];
}

function getNavigation(mode: LandingHeaderMode, locale: Locale): NavEntry[] {
  if (mode === "creators") {
    if (locale === "es") {
      return [
        {
          label: "Herramientas",
          links: [
            { href: "#planner", label: "Calendario y cola" },
            { href: "#analytics", label: "Métricas en vivo" },
            { href: "#create", label: "Revisión IA de briefs" },
            { href: "#mediakit", label: "Media kit en vivo" },
            { href: "/app/creator", label: "Abrir Creator Studio" },
            { href: "/demo/creator", label: "Demo interactivo" },
          ],
        },
        { label: "Canales", href: "#channels" },
        { label: "Planes", href: "#pricing" },
        { label: "Preguntas", href: "#faq" },
      ];
    }
    return [
      {
        label: "Creator Tools",
        links: [
          { href: "#planner", label: "Posting Planner" },
          { href: "#analytics", label: "Live Analytics" },
          { href: "#create", label: "AI Brief Checks" },
          { href: "#mediakit", label: "Live Media Kit" },
          { href: "/app/creator", label: "Open Creator Studio" },
          { href: "/demo/creator", label: "Interactive creator demo" },
        ],
      },
      { label: "Channels", href: "#channels" },
      { label: "Pricing", href: "#pricing" },
      { label: "FAQ", href: "#faq" },
    ];
  }

  if (locale === "es") {
    return [
      {
        label: "Producto",
        links: [
          { href: "/brand", label: "Brand Studio" },
          { href: "/creators", label: "Portafolios de creadores" },
          { href: "/deliverables", label: "Revisor IA" },
          { href: "#campaign", label: "Resumen de campaña" },
          { href: "/demo/brand", label: "Revisar campaña de ejemplo" },
        ],
      },
      { label: "Cómo funciona", href: "#how-it-works" },
      {
        label: "Precios",
        links: [
          { href: "#pricing", label: "Planes para marcas" },
          { href: "#rates", label: "Tarifas de creadores" },
          { href: "#cycle", label: "Calendario de pagos" },
        ],
      },
    ];
  }

  return [
    {
      label: "Product",
      links: [
        { href: "/brand", label: "Brand Studio" },
        { href: "/creators", label: "Creator portfolios" },
        { href: "/deliverables", label: "AI Reviewer" },
        { href: "#campaign", label: "Campaign overview" },
        { href: "/demo/brand", label: "Review a sample campaign" },
      ],
    },
    { label: "How it works", href: "#how-it-works" },
    {
      label: "Pricing",
      links: [
        { href: "#pricing", label: "Brand plans" },
        { href: "#rates", label: "Creator rates" },
        { href: "#cycle", label: "Payment schedule" },
      ],
    },
  ];
}

function revealPrice(hash: string) {
  if (hash === "#rates" || hash === "#cycle") {
    document.querySelector<HTMLDetailsElement>(hash)?.setAttribute("open", "");
  }
}

export function LandingHeader({
  signedIn,
  mode = "brands",
}: {
  signedIn: boolean;
  mode?: LandingHeaderMode;
}) {
  const [locale] = useLocale();
  const [opened, setOpened] = useState<string | null>(null);
  const header = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const isCreators = mode === "creators";
  const isEs = locale === "es";
  const account = signedIn
    ? isEs
      ? "Mi cuenta"
      : "My account"
    : isEs
      ? "Iniciar sesión"
      : "Sign in";
  const navigation = getNavigation(mode, locale);
  const close = () => setOpened(null);

  useEffect(() => {
    if (isCreators) return;
    const reveal = () => revealPrice(window.location.hash);
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [isCreators]);

  function item({ href, label }: NavLinkItem) {
    return href.startsWith("#") ? (
      <a
        key={href}
        href={href}
        onClick={() => {
          if (!isCreators) revealPrice(href);
          close();
        }}
      >
        {label}
      </a>
    ) : (
      <Link
        key={href}
        href={href}
        transitionTypes={["nav-forward"]}
        onClick={close}
      >
        {label}
      </Link>
    );
  }

  useEffect(() => {
    if (!opened) return;
    function outside(event: Event) {
      if (!header.current?.contains(event.target as Node)) setOpened(null);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpened(null);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [opened]);

  function toggle(button: HTMLButtonElement, name: string) {
    trigger.current = button;
    setOpened(opened === name ? null : name);
  }

  const switchHref = isCreators ? "/" : "/for-creators";
  const switchLabel = isCreators
    ? isEs
      ? "Soy una marca"
      : "I'm a brand"
    : isEs
      ? "Soy creador"
      : "I'm a creator";
  const switchTransition = isCreators ? "nav-back" : "nav-forward";

  return (
    <header className={styles.header} ref={header}>
      <div className={styles.inner}>
        <ViewTransition name="onset-brand" share="brand-morph" default="none">
          <Link
            href={isCreators ? "/for-creators" : "/"}
            aria-label={isCreators ? "Onset for Creators home" : "Onset home"}
            className={styles.logo}
            onClick={close}
          >
            <Image src="/onset.svg" width={37} height={37} alt="" />
            Onset
          </Link>
        </ViewTransition>

        <nav
          key={`nav-${mode}`}
          className={`${styles.nav} ${styles.navSwap}`}
          aria-label="Primary navigation"
        >
          {navigation.map(({ label, href, links }) =>
            links ? (
              <div
                className={styles.group}
                key={label}
                onBlur={(event) => {
                  if (
                    event.relatedTarget &&
                    !event.currentTarget.contains(event.relatedTarget) &&
                    opened === label
                  ) {
                    close();
                  }
                }}
              >
                <button
                  type="button"
                  aria-expanded={opened === label}
                  aria-controls={`${mode}-${label}`}
                  onClick={(event) => toggle(event.currentTarget, label)}
                >
                  {label}{" "}
                  <ChevronDown aria-hidden="true" size={15} strokeWidth={2.4} />
                </button>
                <div
                  id={`${mode}-${label}`}
                  className={styles.dropdown}
                  hidden={opened !== label}
                  inert={opened !== label}
                >
                  {links.map(item)}
                </div>
              </div>
            ) : href ? (
              item({ href, label })
            ) : null,
          )}
        </nav>

        <div
          key={`actions-${mode}`}
          className={`${styles.actions} ${styles.navSwap}`}
        >
          <Link
            className={styles.signIn}
            href="/login"
            transitionTypes={["nav-forward"]}
            onClick={close}
          >
            {account}
          </Link>
          <Link
            className={styles.browse}
            href={switchHref}
            transitionTypes={[switchTransition]}
            onClick={close}
          >
            {switchLabel}
          </Link>
          <LanguageSwitcher />
          <button
            type="button"
            className={styles.menuButton}
            aria-expanded={opened === "mobile"}
            aria-controls="landing-menu"
            aria-label={
              opened === "mobile"
                ? isEs
                  ? "Cerrar menú"
                  : "Close navigation"
                : isEs
                  ? "Abrir menú"
                  : "Open navigation"
            }
            onClick={(event) => toggle(event.currentTarget, "mobile")}
          >
            {opened === "mobile" ? (
              <X aria-hidden="true" />
            ) : (
              <Menu aria-hidden="true" />
            )}
          </button>
        </div>

        <nav
          className={styles.mobile}
          id="landing-menu"
          aria-label="Mobile navigation"
          hidden={opened !== "mobile"}
          inert={opened !== "mobile"}
        >
          <Link
            href="/login"
            transitionTypes={["nav-forward"]}
            onClick={close}
          >
            {account}
          </Link>
          <Link
            href={switchHref}
            transitionTypes={[switchTransition]}
            onClick={close}
          >
            {switchLabel}
          </Link>
          {navigation.flatMap(({ href, label, links }) =>
            links ? links.map(item) : href ? [item({ href, label })] : [],
          )}
        </nav>
      </div>
    </header>
  );
}
