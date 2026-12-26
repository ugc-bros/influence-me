import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { OnsetLogo } from "./OnsetLogo";
import styles from "./MinimalHeader.module.css";

export function MinimalHeader({
  backHref = "/",
  backLabel = "Back to home",
}: {
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" aria-label="Onset home" className={styles.brand}>
          <OnsetLogo size="md" />
        </Link>
        <Link href={backHref} className={styles.backLink}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{backLabel}</span>
        </Link>
      </div>
    </header>
  );
}
