import type { Metadata } from "next";
import Link from "next/link";
import { OnsetMark } from "@/components/ui";
import { BrandOnboarding } from "./BrandOnboarding";
import styles from "./shell.module.css";

export const metadata: Metadata = { title: "Brand setup · Onset", robots: { index: false } };

export default function BrandOnboardingPage() {
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link href="/" aria-label="Onset home" className={styles.brand}>
          <OnsetMark size={30} tone="dark" />
          <span>Onset</span>
        </Link>
      </header>
      <div className={styles.stage}>
        <BrandOnboarding />
      </div>
    </div>
  );
}
