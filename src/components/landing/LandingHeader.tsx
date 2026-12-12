"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronDown, Menu, X } from "lucide-react";
import styles from "./Header.module.css";

const product = [
  { href: "/brand", label: "Brand Studio" },
  { href: "/creators", label: "Creator portfolios" },
  { href: "/deliverables", label: "AI Reviewer" },
  { href: "#campaign", label: "Campaign overview" },
  { href: "/demo/brand", label: "Review a sample campaign" },
];

const pricing = [
  { href: "#pricing", label: "Brand plans" },
  { href: "#rates", label: "Creator rates" },
  { href: "#cycle", label: "Payment schedule" },
];

const navigation = [
  { label: "Product", links: product },
  { label: "How it works", href: "#how-it-works" },
  { label: "Pricing", links: pricing },
  { label: "For creators", href: "/demo/creator" },
];

function revealPrice(hash: string) {
  if (hash === "#rates" || hash === "#cycle") {
    document.querySelector<HTMLDetailsElement>(hash)?.setAttribute("open", "");
  }
}

export function LandingHeader({ signedIn }: { signedIn: boolean }) {
  const [opened, setOpened] = useState<string | null>(null);
  const header = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const account = signedIn ? "My account" : "Sign in";
  const close = () => setOpened(null);

  useEffect(() => {
    const reveal = () => revealPrice(window.location.hash);
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, []);

  function item({ href, label }: { href: string; label: string }) {
    return href.startsWith("#") ? (
      <a key={href} href={href} onClick={() => { revealPrice(href); close(); }}>{label}</a>
    ) : (
      <Link key={href} href={href} onClick={close}>{label}</Link>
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

  return (
    <header className={styles.header} ref={header}>
      <div className={styles.inner}>
        <Link href="/" aria-label="Onset home" className={styles.logo} onClick={close}>
          <Image src="/onset.svg" width={37} height={37} alt="" />
          Onset
        </Link>
        <nav className={styles.nav} aria-label="Primary navigation">
          {navigation.map(({ label, href, links }) => links ? (
            <div className={styles.group} key={label} onBlur={(event) => {
              if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) && opened === label) close();
            }}>
              <button type="button" aria-expanded={opened === label} aria-controls={label}
                onClick={(event) => toggle(event.currentTarget, label)}>
                {label} <ChevronDown aria-hidden="true" size={15} strokeWidth={2.4} />
              </button>
              <div id={label} className={styles.dropdown} hidden={opened !== label} inert={opened !== label}>
                {links.map(item)}
              </div>
            </div>
          ) : item({ href, label }))}
        </nav>
        <div className={styles.actions}>
          <Link className={styles.signIn} href="/login" onClick={close}>{account}</Link>
          <Link className={styles.browse} href="/creators" onClick={close}>Browse creators</Link>
          <Link className={styles.start} href="/brand" onClick={close}>
            Create a brief <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <button type="button" className={styles.menuButton}
            aria-expanded={opened === "mobile"} aria-controls="landing-menu"
            aria-label={opened === "mobile" ? "Close navigation" : "Open navigation"}
            onClick={(event) => toggle(event.currentTarget, "mobile")}>
            {opened === "mobile" ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
        <nav className={styles.mobile} id="landing-menu" aria-label="Mobile navigation" hidden={opened !== "mobile"} inert={opened !== "mobile"}>
          <Link href="/login" onClick={close}>{account}</Link>
          {navigation.flatMap(({ href, label, links }) => links ? links.map(item) : [item({ href, label })])}
        </nav>
      </div>
    </header>
  );
}
